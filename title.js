import { auth, db, login, signOut, onAuthStateChanged, ref, onValue } from './firebase.js';
import { paymentConfig } from './config.js';

const $ = id => document.getElementById(id);
const id = new URLSearchParams(location.search).get('id');
const validId = /^[\w-]{1,80}$/.test(id || '');
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 });
const purchaseBranch = paymentConfig.mode === 'production' ? 'aarPurchases' : 'aarSandboxPurchases';
let content, user, owned = false, busy = false, checking = false, orderId, unsubscribe, authRevision = 0;
let cashfreeScript, pendingUsesForm = null;

function secureURL(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function player(url, preview = false) {
  const candidate = url.origin === 'https://www.youtube-nocookie.com'
    ? /^\/embed\/([A-Za-z0-9_-]{11})\/?$/.exec(url.pathname)?.[1]
    : url.hostname === 'youtu.be' ? url.pathname.slice(1)
    : ['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(url.hostname)
      ? url.searchParams.get('v') || url.pathname.split('/')[2] : null;
  const youtube = /^[\w-]{11}$/.test(candidate || '');
  const element = document.createElement(youtube ? 'iframe' : 'video');
  if (youtube) {
    element.src = 'https://www.youtube-nocookie.com/embed/' + candidate + '?autoplay=1&rel=0' +
      (preview ? '&mute=1&controls=0&loop=1&playlist=' + candidate : '');
    element.title = 'YouTube video player';
    element.referrerPolicy = 'strict-origin-when-cross-origin';
    element.allow = 'autoplay; encrypted-media; fullscreen';
    element.allowFullscreen = true;
    return element;
  }
  element.src = url.href;
  element.controls = !preview;
  element.muted = preview;
  element.autoplay = true;
  element.loop = preview;
  element.playsInline = true;
  element.style.cssText = 'width:100%;height:100%;object-fit:' + (preview ? 'cover' : 'contain');
  return element;
}

function status(message) {
  $('status').textContent = message;
}

function actions() {
  const published = content?.status === 'published';
  const free = published && content.access === 'free';
  const paid = published && content.access === 'paid' && Number.isInteger(content.priceMinor) && content.priceMinor >= 100;
  const button = $('checkout');
  button.hidden = !(free || paid);
  button.disabled = busy || checking || !paymentConfig.workerURL;
  button.textContent = owned || free ? 'Watch now' : paid ? 'Purchase — ' + money.format(content.priceMinor / 100) : '';
  $('checkPayment').hidden = !published || !orderId || owned;
  $('checkPayment').disabled = busy || checking;
  $('availability').textContent = content?.status === 'upcoming' ? 'Coming soon.'
    : (free || paid) && !paymentConfig.workerURL ? 'Playback and checkout are being configured.'
      : published && !free && !paid ? 'Availability will be announced.' : '';
}

function render(item) {
  content = item;
  $('preview').replaceChildren();
  $('playTrailerBtn').hidden = true;
  $('titleHero').style.backgroundImage = '';
  if (!item || !['published', 'upcoming'].includes(item.status)) {
    $('name').textContent = 'Title unavailable';
    $('description').textContent = '';
    $('story').textContent = '';
    $('metadata').replaceChildren();
    actions();
    return;
  }
  document.title = 'AAR TV — ' + item.name;
  $('name').textContent = item.name;
  $('description').textContent = item.description;
  $('story').textContent = item.description;
  $('state').textContent = item.status === 'upcoming' ? 'COMING SOON' : 'AAR TV ORIGINAL';
  $('metadata').replaceChildren(...[item.rating, item.genre, item.type].filter(Boolean).map(label => {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = label;
    return chip;
  }));
  const poster = secureURL(item.poster);
  const trailer = secureURL(item.trailer);
  if (poster) $('titleHero').style.backgroundImage = 'url(' + JSON.stringify(poster.href) + ')';
  if (trailer) {
    $('preview').append(player(trailer, true));
    $('playTrailerBtn').hidden = false;
    $('playTrailerBtn').onclick = () => {
      $('episodes').replaceChildren();
      $('player').replaceChildren(player(trailer));
      $('trailerDialog').showModal();
    };
  }
  actions();
}

async function api(account, path, body) {
  const base = secureURL(paymentConfig.workerURL);
  if (!base) throw new Error('Checkout is being configured.');
  const response = await fetch(new URL(path, base), {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + await account.getIdToken(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error'
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The payment service is unavailable.');
  return result;
}

function markPurchased() {
  if (!owned) status('Payment successful');
  owned = true;
  orderId = null;
  actions();
}

async function verify(account, revision, retries = 0) {
  if (checking || !orderId || owned) return;
  checking = true;
  actions();
  status('Verifying payment');
  try {
    for (let attempt = 0; attempt <= retries; attempt++) {
      const result = await api(account, '/orders/status?order=' + encodeURIComponent(orderId));
      if (revision !== authRevision || owned) return;
      if (result.contentId !== id) throw new Error('Order does not match this title.');
      if (result.status === 'paid') return markPurchased();
      if (['failed', 'expired'].includes(result.status)) {
        status('Payment failed');
        return;
      }
      status('Payment pending');
      if (attempt === retries) return;
      await new Promise(resolve => setTimeout(resolve, 2500 * (attempt + 1)));
      if (revision !== authRevision || owned) return;
    }
  } catch (error) {
    if (revision === authRevision && !owned) status(error.message);
  } finally {
    if (revision === authRevision) {
      checking = false;
      actions();
    }
  }
}

async function showPlayback(account, revision) {
  const { sources } = await api(account, '/playback?id=' + encodeURIComponent(id));
  if (revision !== authRevision) return;
  const play = source => {
    const url = secureURL(source.url);
    if (url) $('player').replaceChildren(player(url));
  };
  const controls = $('episodes');
  controls.replaceChildren();
  if (content.type === 'Web series') {
    for (const source of sources) {
      const button = document.createElement('button');
      button.className = 'button button-glass';
      button.textContent = source.name;
      button.onclick = () => play(source);
      controls.append(button);
    }
  }
  play(sources[0]);
  $('trailerDialog').showModal();
}

function loadCashfree() {
  if (window.Cashfree) return Promise.resolve();
  cashfreeScript ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.onload = resolve;
    script.onerror = () => {
      cashfreeScript = null;
      script.remove();
      reject(new Error('Cashfree checkout could not be loaded.'));
    };
    document.head.append(script);
  });
  return cashfreeScript;
}

$('checkout').onclick = async () => {
  try {
    if (!user) {
      await login();
      return;
    }
    if (!owned && content.access === 'paid') {
      const linkedPhone = (user.phoneNumber || '').replace(/^\+91/, '');
      $('phone').value = /^[6-9]\d{9}$/.test(linkedPhone) ? linkedPhone : '';
      $('purchasePrice').textContent = 'Purchase — ' + money.format(content.priceMinor / 100);
      const usesForm = pendingUsesForm ?? Boolean(content.paymentFormURL);
      $('phone').required = !usesForm;
      $('phone').hidden = usesForm;
      document.querySelector('label[for=phone]').hidden = $('phone').hidden;
      $('checkoutHelp').textContent = usesForm
        ? 'Use your sign-in email on the payment form. Studio will verify your booking before playback opens.'
        : 'Cashfree uses the email from your Google sign-in.';
      $('purchaseDialog').showModal();
      return;
    }
    await showPlayback(user, authRevision);
  } catch (error) {
    status(error.message);
  }
};

$('purchaseForm').onsubmit = async event => {
  event.preventDefault();
  const account = user;
  const revision = authRevision;
  if (!account || busy || checking || owned || content?.status !== 'published' || content.access !== 'paid') return;
  const displayedPrice = content.priceMinor;
  const phone = $('phone').value.trim();
  $('phone').value = '';
  $('purchaseDialog').close();
  busy = true;
  actions();
  status('Processing payment');
  try {
    const result = await api(account, '/orders', { contentId: id, phone });
    if (revision !== authRevision || owned) return;
    if (result.status === 'paid') return markPurchased();
    orderId = result.orderId;
    if (result.formURL && result.mode === paymentConfig.mode) {
      const form = secureURL(result.formURL);
      if (!form) throw new Error('Invalid payment form.');
      $('bookingRef').value = orderId;
      $('bookingEmail').textContent = account.email;
      $('bookingAmount').textContent = money.format(result.amountMinor / 100);
      $('openForm').href = form.href;
      $('formDialog').showModal();
      status('Awaiting Studio verification. Keep your booking reference.');
      return;
    }
    if (!result.paymentSessionId) return status('Payment pending');
    if (result.mode !== paymentConfig.mode) throw new Error('The payment environment could not be verified.');
    if (result.amountMinor !== displayedPrice &&
        !window.confirm('The open Cashfree order is for ' + money.format(result.amountMinor / 100) + '. Continue?')) {
      return status('Checkout cancelled.');
    }
    await loadCashfree();
    if (revision !== authRevision || owned) return;
    await window.Cashfree({ mode: result.mode }).checkout({
      paymentSessionId: result.paymentSessionId,
      redirectTarget: '_self'
    });
    if (revision === authRevision && !owned) await verify(account, revision);
  } catch (error) {
    if (revision === authRevision && !owned) status(error.message);
  } finally {
    if (revision === authRevision) {
      busy = false;
      actions();
    }
  }
};

$('checkPayment').onclick = () => user && verify(user, authRevision, 2);
window.addEventListener('pageshow', event => {
  // Some browsers restore the title from cache when leaving hosted checkout.
  if (event.persisted && user && !owned) {
    busy = false;
    verify(user, authRevision, 2);
  }
});
$('cancelPurchase').onclick = () => $('purchaseDialog').close();
$('moreBtn').onclick = () => $('about').scrollIntoView({ behavior: 'smooth' });
$('closeTrailer').onclick = () => $('trailerDialog').close();
$('trailerDialog').onclose = () => {
  $('player').replaceChildren();
  $('episodes').replaceChildren();
};
$('accountBtn').onclick = () => (user ? signOut(auth) : login()).catch(error => status(error.message));

onAuthStateChanged(auth, async account => {
  const revision = ++authRevision;
  unsubscribe?.();
  if ($('trailerDialog').open) $('trailerDialog').close();
  if ($('formDialog').open) $('formDialog').close();
  if ($('purchaseDialog').open) $('purchaseDialog').close();
  user = account;
  pendingUsesForm = null;
  owned = busy = checking = false;
  orderId = null;
  status('');
  $('accountBtn').textContent = user ? 'Sign out' : 'Sign in';
  actions();
  if (!account || !validId || !paymentConfig.workerURL) return;
  unsubscribe = onValue(ref(db, purchaseBranch + '/' + account.uid + '/' + id), snapshot => {
    if (revision === authRevision && snapshot.exists()) markPurchased();
  }, () => {});
  try {
    const result = await api(account, '/purchases/status?id=' + encodeURIComponent(id));
    if (revision !== authRevision || owned) return;
    if (result.purchased) return markPurchased();
    if (result.orderId) {
      orderId = result.orderId;
      pendingUsesForm = result.usesForm;
      const returned = new URLSearchParams(location.search).get('order') === orderId;
      await verify(account, revision, returned ? 3 : 0);
    }
  } catch (error) {
    if (revision === authRevision && !owned) status(error.message);
  }
});

if (validId) onValue(ref(db, 'aarCatalog/' + id), snapshot => render(snapshot.val()), error => status(error.message));
else render(null);

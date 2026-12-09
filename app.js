import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-analytics.js";
import { getDatabase, ref, push, get, onValue, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBc85QTyc4ywUucn7av4Pop3tgo4ZPcocE",
  authDomain: "rmusicandmovies-903e0.firebaseapp.com",
  databaseURL: "https://rmusicandmovies-903e0-default-rtdb.firebaseio.com",
  projectId: "rmusicandmovies-903e0",
  storageBucket: "rmusicandmovies-903e0.firebasestorage.app",
  messagingSenderId: "54973536280",
  appId: "1:54973536280:web:4da8d8e24ac9c85c4a0b6d",
  measurementId: "G-WLF54925ZE"
};

const app = initializeApp(firebaseConfig);
isSupported().then(ok => { if (ok) getAnalytics(app); }).catch(() => {});
const auth = getAuth(app);
const db = getDatabase(app);
const TITLE_ID = "loveriya";
let preordered = false;
let stopPreorderWatch = null;
const PAYMENT_URL = "https://payments.cashfree.com/forms/loveriya"; // pre-order payment page (opens in a new tab)
const provider = new GoogleAuthProvider();

const $ = id => document.getElementById(id);
let user = null;

function notice(title, text, action) {
  $('noticeTitle').textContent = title;
  $('noticeText').textContent = text;
  $('noticeOk').textContent = action ? action.label : 'OK';
  $('noticeOk').onclick = () => { $('noticeDialog').close(); if (action) action.run(); };
  $('noticeDialog').showModal();
}

// One button: Google decides whether this is a new account or an existing one.
onAuthStateChanged(auth, async u => {
  user = u;
  preordered = false;
  if (stopPreorderWatch) { stopPreorderWatch(); stopPreorderWatch = null; }
  renderPreorder();
  if (u) {
    // Live check: updates by itself the moment the server records the payment.
    stopPreorderWatch = onValue(ref(db, `users/${u.uid}/preorders/${TITLE_ID}`),
      snap => { const now = snap.exists(); if (now !== preordered) { preordered = now; renderPreorder(); } },
      () => {});
  }
  const btn = $('accountBtn');
  if (u) {
    const name = (u.displayName || u.email || 'Account').split(' ')[0];
    btn.innerHTML = '';
    if (u.photoURL) {
      const img = document.createElement('img');
      img.className = 'avatar'; img.src = u.photoURL; img.alt = ''; img.referrerPolicy = 'no-referrer';
      btn.appendChild(img);
    }
    btn.appendChild(document.createTextNode(name));
  } else {
    btn.textContent = 'Sign In';
  }
});

$('accountBtn').onclick = async () => {
  if (user) {
    notice(user.displayName || 'Signed in', user.email || '', { label: 'Sign out', run: () => signOut(auth) });
    return;
  }
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
    notice('Sign in failed', e.code === 'auth/unauthorized-domain'
      ? 'This domain is not authorised in Firebase yet.'
      : 'Could not sign in with Google. Please try again.');
  }
};

function setInfoLang(l) {
  const hi = l === 'hi';
  $('infoTextEn').hidden = hi; $('infoTextHi').hidden = !hi;
  $('infoEn').classList.toggle('active', !hi); $('infoHi').classList.toggle('active', hi);
}
$('infoEn').onclick = () => setInfoLang('en');
$('infoHi').onclick = () => setInfoLang('hi');
$('moreBtn').onclick = () => $('infoDialog').showModal();
$('closeInfo').onclick = () => $('infoDialog').close();
// Tap outside the popup to close it.
$('infoDialog').addEventListener('click', e => {
  if (e.target !== e.currentTarget) return;
  const r = e.currentTarget.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.currentTarget.close();
});
$('closeNotice').onclick = () => $('noticeDialog').close();

function renderPreorder() {
  const box = $('preorderBox');
  if (!box) return;
  box.innerHTML = '';
  if (preordered) {
    const d = document.createElement('div');
    d.className = 'preordered';
    d.textContent = '✓ Pre-ordered';
    box.appendChild(d);
    return;
  }
  const pay = document.createElement('a');
  pay.className = 'button button-light';
  pay.id = 'paymentLink';
  pay.href = PAYMENT_URL;
  pay.target = '_blank';
  pay.rel = 'noopener noreferrer';
  pay.textContent = 'Continue to Payment';
  box.appendChild(pay);
  const hint = document.createElement('p');
  hint.className = 'preorder-note';
  hint.textContent = 'The payment page opens in a new tab.';
  box.appendChild(hint);
  if (user && user.email) {
    const note = document.createElement('p');
    note.className = 'preorder-note';
    note.textContent = 'Signed in as ' + user.email;
    box.appendChild(note);
  }
}
$('preorderBtn').onclick = () => {
  renderPreorder();
  $('preorderDialog').showModal();
};
$('closePreorder').onclick = () => $('preorderDialog').close();

const TRAILER_EMBED = 'https://www.youtube-nocookie.com/embed/eqOImjOmwW4?autoplay=1&rel=0&modestbranding=1&playsinline=1';
$('playTrailerBtn').onclick = () => {
  $('trailerFrame').src = TRAILER_EMBED;
  $('trailerDialog').showModal();
};
function closeTrailer() {
  $('trailerDialog').close();
  $('trailerFrame').src = 'about:blank';
}
$('closeTrailer').onclick = closeTrailer;
$('trailerDialog').addEventListener('click', e => {
  if (e.target === $('trailerDialog')) closeTrailer();
});
renderPreorder();

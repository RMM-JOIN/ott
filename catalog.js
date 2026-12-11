import { firebaseConfig } from './config.js';
const $=id=>document.getElementById(id);let catalog={},history={},stop;
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n}
function poster(c){try{const u=new URL(c.poster);if(u.protocol==='https:')return u.href}catch{}return 'logo.png'}
function link(id){return 'title.html?id='+encodeURIComponent(id)}
function card(id,c,landing){const a=el('a',landing?'title-card':'poster-card');a.href=link(id);const art=landing?el('div','title-art'):a;const im=el('img',landing?'catalog-cover':'');im.src=poster(c);im.alt=c.name||'';art.append(im);if(landing){art.append(el('div','title-art-shade'),el('div','title-label','AAR TV ORIGINAL'),el('div','title-name',c.name));a.append(art);const m=el('div','title-meta'),d=el('div');d.append(el('h3','',c.name),el('p','',c.genre));m.append(d,el('span','coming-tag',c.status==='upcoming'?'COMING SOON':'EXPLORE'));a.append(m)}else{a.append(el('span','poster-tag','AAR TV ORIGINAL'));const d=el('div','poster-caption');d.append(el('b','',c.name),el('small','',[c.genre,c.rating].filter(Boolean).join(' · ')));a.append(d)}return a}
function render(){const entries=Object.entries(catalog).filter(([,c])=>['published','upcoming'].includes(c?.status));for(const [id,items] of [['catalogGrid',entries],['published',entries.filter(([,c])=>c.status==='published')],['upcoming',entries.filter(([,c])=>c.status==='upcoming')],['continue',entries.filter(([id,c])=>c.status==='published'&&history[id])]]){$(id).replaceChildren(...items.map(([k,c])=>card(k,c,id==='catalogGrid')));if(!items.length)$(id).append(el('p','',id==='continue'?'Your viewing history will appear here.':'New stories will appear here.'))}document.querySelector('.catalog-count').textContent=entries.length+' TITLES';const hero=document.querySelector('.stream-hero');hero.hidden=!entries.length;if(entries.length){const [id,c]=entries.find(([,c])=>c.status==='published')||entries[0];hero.querySelector('img').src=poster(c);hero.querySelector('img').alt=c.name;hero.querySelector('h1').textContent=c.name;hero.querySelector('p').textContent=c.description;hero.querySelectorAll('a').forEach(a=>a.href=link(id));}}

let live = false;
let loading = false;
function displayCatalog(value) {
  catalog = value || {};
  $('catalogStatus').textContent = '';
  render();
}
async function refreshPublicCatalog() {
  if (live || loading) return;
  loading = true;
  try {
    const url = new URL('/aarCatalog.json', firebaseConfig.databaseURL);
    const response = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(15000)});
    if (!response.ok) throw new Error('Catalog unavailable');
    const value = await response.json();
    if (!live) displayCatalog(value);
  } catch {
    if (!live) $('catalogStatus').textContent = 'Catalog could not be loaded. Refresh the page to retry.';
  } finally {
    loading = false;
  }
}
refreshPublicCatalog();
setInterval(() => { if (!document.hidden) refreshPublicCatalog(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshPublicCatalog(); });
import('./firebase.js').then(({auth, db, ref, onValue, onAuthStateChanged}) => {
  onValue(ref(db,'aarCatalog'), snapshot => {
    live = true;
    displayCatalog(snapshot.val());
  }, () => {
    live = false;
    refreshPublicCatalog();
  });
  onAuthStateChanged(auth, user => {
    stop?.();
    history = {};
    if (live || Object.keys(catalog).length) render();
    if (user) stop = onValue(ref(db,'aarHistory/'+user.uid), snapshot => {
      history = snapshot.val() || {};
      if (live || Object.keys(catalog).length) render();
    });
  });
}).catch(() => { /* The public catalog also works without the sign-in SDK. */ });

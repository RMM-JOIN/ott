import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-analytics.js";
import { getDatabase, ref, push, get, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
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
const RENTAL_MS = 48 * 60 * 60 * 1000;
let activeRental = null;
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
  activeRental = u ? await loadRental(u.uid) : null;
  updateRentButton();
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

async function loadRental(uid) {
  try {
    const snap = await get(ref(db, `users/${uid}/purchases`));
    let best = null;
    snap.forEach(c => {
      const p = c.val();
      if (p.titleId === TITLE_ID && p.expiresAt > Date.now() && (!best || p.expiresAt > best.expiresAt)) best = p;
    });
    return best;
  } catch (e) { return null; }
}

function updateRentButton() {
  $('rentBtn').textContent = activeRental ? 'Rented' : 'Rent now';
}

$('rentBtn').onclick = () => {
  if (!user) return $('accountBtn').click();
  if (activeRental) {
    return notice('You have LOVERIYA', 'Available until ' + new Date(activeRental.expiresAt).toLocaleString() + '.');
  }
  notice('Rent LOVERIYA', 'Payments are not connected yet, so this saves a test rental to your account for 48 hours.', {
    label: 'Rent',
    run: async () => {
      const rental = { titleId: TITLE_ID, title: 'LOVERIYA', rentedAt: serverTimestamp(), expiresAt: Date.now() + RENTAL_MS };
      try {
        await push(ref(db, `users/${user.uid}/purchases`), rental);
        activeRental = await loadRental(user.uid);
        updateRentButton();
        notice('Rented', 'LOVERIYA is saved to your account.');
      } catch (e) { notice('Could not save', 'Please check your database rules and try again.'); }
    }
  });
};
$('moreBtn').onclick = () => notice('LOVERIYA', 'More details about this title are coming soon.');
$('closeNotice').onclick = () => $('noticeDialog').close();

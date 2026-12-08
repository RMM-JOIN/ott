import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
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

const auth = getAuth(initializeApp(firebaseConfig));
const provider = new GoogleAuthProvider();
const accountBtn = document.getElementById("accountBtn");
const intro = document.getElementById("introExperience");
const streamingApp = document.getElementById("streamingApp");
const heroSignIn = document.getElementById("heroSignIn");
let currentUser = null;

function renderAccount() {
  accountBtn.replaceChildren();
  if (!currentUser) {
    accountBtn.textContent = "Sign In";
    return;
  }
  if (currentUser.photoURL) {
    const avatar = document.createElement("img");
    avatar.src = currentUser.photoURL;
    avatar.className = "avatar";
    avatar.alt = "";
    avatar.referrerPolicy = "no-referrer";
    accountBtn.append(avatar);
  }
  const label = (currentUser.displayName || currentUser.email || "Account").split(" ")[0];
  accountBtn.append(document.createTextNode(`${label} · Sign out`));
}

function renderExperience() {
  const signedIn = Boolean(currentUser);
  intro.hidden = signedIn;
  streamingApp.hidden = !signedIn;
  document.body.classList.toggle("is-authenticated", signedIn);
  const nav = document.querySelector(".top-nav");
  if (nav) {
    nav.innerHTML = signedIn
      ? '<a href="#streamingApp">Browse</a><a href="terms.html">Terms</a><a href="refund.html">Refunds</a>'
      : '<a href="#shows">Explore</a><a href="terms.html">Terms</a><a href="refund.html">Refunds</a>';
  }
  if (signedIn) window.scrollTo({ top: 0, behavior: "instant" });
}

onAuthStateChanged(auth, user => {
  currentUser = user;
  renderAccount();
  renderExperience();
});

async function handleAccount() {
  if (currentUser) {
    if (window.confirm("Sign out of AAR TV?")) await signOut(auth);
    return;
  }
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    if (error.code === "auth/popup-closed-by-user" || error.code === "auth/cancelled-popup-request") return;
    window.alert(error.code === "auth/unauthorized-domain"
      ? "This website domain must first be authorised in Firebase Authentication."
      : "Could not sign in. Please try again.");
  }
}

accountBtn.addEventListener("click", handleAccount);
heroSignIn?.addEventListener("click", handleAccount);

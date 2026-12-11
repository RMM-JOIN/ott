import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,signOut,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getDatabase,ref,onValue,get,set,update,push,remove} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import {firebaseConfig} from './config.js';
const app=initializeApp(firebaseConfig); export const auth=getAuth(app),db=getDatabase(app),login=()=>signInWithPopup(auth,new GoogleAuthProvider()); export {ref,onValue,get,set,update,push,remove,signOut,onAuthStateChanged};

import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBJmYvTpUHyoOYYG7uHZquijjBTMAZjcos",
  authDomain: "wawa-forwarder.firebaseapp.com",
  projectId: "wawa-forwarder",
  storageBucket: "wawa-forwarder.firebasestorage.app",
  messagingSenderId: "1064872843014",
  appId: "1:1064872843014:web:fc0b14a8b7ad9991bcb087",
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

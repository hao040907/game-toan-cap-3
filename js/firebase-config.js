import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD6GDTIgbXBDNXZINaSwmG0JRuBd8-BVQk",
  authDomain: "game-toan-cap-3.firebaseapp.com",
  projectId: "game-toan-cap-3",
  storageBucket: "game-toan-cap-3.firebasestorage.app",
  messagingSenderId: "294123517362",
  appId: "1:294123517362:web:a7d39af6d204195e95a0ab",
  measurementId: "G-1E9HJP1QT3"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
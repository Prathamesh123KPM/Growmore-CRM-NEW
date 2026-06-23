import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ""
};

// Check if credentials are valid and not default placeholders
const isConfigured = 
  Boolean(firebaseConfig.apiKey) && 
  firebaseConfig.apiKey !== "YOUR_API_KEY" && 
  !firebaseConfig.apiKey.includes("placeholder") &&
  !firebaseConfig.apiKey.includes("dummy");

let dbInstance: ReturnType<typeof getFirestore> | null = null;

if (isConfigured) {
  try {
    const app = initializeApp(firebaseConfig);
    dbInstance = getFirestore(app);
    console.log("Firebase Firestore initialized successfully.");
  } catch (err) {
    console.warn("Firebase initialization failed, falling back to local simulation:", err);
  }
} else {
  console.warn(
    "Firebase credentials are not configured in your .env file. " +
    "Dashboards are running in fallback Mode using LocalStorage."
  );
}

export const db = dbInstance;
export const isFirebaseConfigured = isConfigured && dbInstance !== null;

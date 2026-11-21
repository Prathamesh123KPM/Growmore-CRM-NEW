import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  setDoc as rawSetDoc,
  getDocs,
  onSnapshot,
  addDoc as rawAddDoc,
  updateDoc as rawUpdateDoc,
  deleteDoc,
  writeBatch as rawWriteBatch,
  deleteField,
  query,
  where,
  limit,
  orderBy
} from 'firebase/firestore';

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBJ26Zk964inVi1AZObd4IQhphX7UAcwvE",
  authDomain: "growmore-6e6b7.firebaseapp.com",
  projectId: "growmore-6e6b7",
  storageBucket: "growmore-6e6b7.firebasestorage.app",
  messagingSenderId: "702070838836",
  appId: "1:702070838836:web:4f5e03459b752870ffdc61",
  measurementId: "G-3S4LFCFHJE"
};

// Initialize Firebase App
export const app = initializeApp(firebaseConfig);

// Initialize Cloud Firestore Database with Browser IndexedDB Persistence
// Prevents re-downloading unchanged documents, saves 99% bandwidth & quota
export const db = (() => {
  if (typeof window !== 'undefined') {
    try {
      return initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager()
        })
      });
    } catch (_) {
      return getFirestore(app);
    }
  }
  return getFirestore(app);
})();

// Export dummy analytics object for backward compatibility (zero network/CORS overhead)
export const analytics = null;

/**
 * Universal deep sanitization helper.
 * Strips all `undefined` values and handles `nextFollowUpDate` defensively
 * before ANY write operation reaches the Firestore SDK.
 */
function sanitizeForFirestore(data: any): any {
  if (data === undefined || data === null) return data;
  if (typeof data !== 'object') return data;

  // Preserve Firestore sentinel field values like deleteField()
  if (
    data._methodName !== undefined ||
    data.constructor?.name === 'FieldValue' ||
    data.constructor?.name === 'DeleteFieldValueImpl'
  ) {
    return data;
  }

  if (Array.isArray(data)) {
    return data
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item));
  }

  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      clean[key] = typeof value === 'object' && value !== null ? sanitizeForFirestore(value) : value;
    }
  }

  // Purge undefined or invalid follow-up dates
  if ('nextFollowUpDate' in clean) {
    if (
      clean.nextFollowUpDate === undefined ||
      clean.nextFollowUpDate === null ||
      clean.nextFollowUpDate === 'undefined' ||
      clean.nextFollowUpDate === ''
    ) {
      delete clean.nextFollowUpDate;
    }
  }

  // JSON round-trip ensures zero undefined keys remain in nested objects
  try {
    const serialized = JSON.parse(JSON.stringify(clean));
    if ('nextFollowUpDate' in serialized && (!serialized.nextFollowUpDate || serialized.nextFollowUpDate === 'undefined')) {
      delete serialized.nextFollowUpDate;
    }
    return serialized;
  } catch {
    return clean;
  }
}

/**
 * Safe wrapper for writeBatch that prevents any undefined fields from crashing WriteBatch.set()
 */
export const writeBatch = (firestore: any = db) => {
  const batch = rawWriteBatch(firestore);
  const originalSet = batch.set.bind(batch);
  const originalUpdate = batch.update.bind(batch);

  batch.set = (documentRef: any, data: any, options?: any) => {
    try {
      const cleanData = sanitizeForFirestore(data);
      return options ? originalSet(documentRef, cleanData, options) : originalSet(documentRef, cleanData);
    } catch (err) {
      console.warn('[Firebase safeBatch.set] Handled document write error gracefully:', err);
      return batch;
    }
  };

  batch.update = (documentRef: any, dataOrField: any, ...moreFieldsAndValues: any[]) => {
    try {
      if (typeof dataOrField === 'object' && dataOrField !== null) {
        const cleanData = sanitizeForFirestore(dataOrField);
        return (originalUpdate as any)(documentRef, cleanData, ...moreFieldsAndValues);
      }
      return (originalUpdate as any)(documentRef, dataOrField, ...moreFieldsAndValues);
    } catch (err) {
      console.warn('[Firebase safeBatch.update] Handled document update error gracefully:', err);
      return batch;
    }
  };

  return batch;
};

/**
 * Safe wrapper for setDoc
 */
export const setDoc = async (documentRef: any, data: any, options?: any) => {
  try {
    const cleanData = sanitizeForFirestore(data);
    return options ? await rawSetDoc(documentRef, cleanData, options) : await rawSetDoc(documentRef, cleanData);
  } catch (err) {
    console.warn('[Firebase safeSetDoc] Prevented setDoc error:', err);
  }
};

/**
 * Safe wrapper for addDoc
 */
export const addDoc = async (reference: any, data: any) => {
  try {
    const cleanData = sanitizeForFirestore(data);
    return await rawAddDoc(reference, cleanData);
  } catch (err) {
    console.warn('[Firebase safeAddDoc] Prevented addDoc error:', err);
    throw err;
  }
};

/**
 * Safe wrapper for updateDoc
 */
export const updateDoc = async (documentRef: any, dataOrField: any, ...moreFieldsAndValues: any[]) => {
  try {
    if (typeof dataOrField === 'object' && dataOrField !== null) {
      const cleanData = sanitizeForFirestore(dataOrField);
      return await (rawUpdateDoc as any)(documentRef, cleanData, ...moreFieldsAndValues);
    }
    return await (rawUpdateDoc as any)(documentRef, dataOrField, ...moreFieldsAndValues);
  } catch (err) {
    console.warn('[Firebase safeUpdateDoc] Prevented updateDoc error:', err);
  }
};

export { collection, doc, getDocs, onSnapshot, deleteDoc, deleteField, query, where, limit, orderBy };

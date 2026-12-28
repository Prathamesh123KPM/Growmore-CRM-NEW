import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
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
import { pruneLegacyStorageKeys } from './utils/crmStorage';

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
export const firebaseConfig = {
  apiKey: "AIzaSyBJ26Zk964inVi1AZObd4IQhphX7UAcwvE",
  authDomain: "growmore-6e6b7.firebaseapp.com",
  projectId: "growmore-6e6b7",
  storageBucket: "growmore-6e6b7.firebasestorage.app",
  messagingSenderId: "702070838836",
  appId: "1:702070838836:web:4f5e03459b752870ffdc61",
  measurementId: "G-3S4LFCFHJE"
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);

// Initialize Firebase Analytics safely
export const analytics = typeof window !== 'undefined'
  ? isSupported().then(supported => supported ? getAnalytics(app) : null).catch(() => null)
  : null;

let firestoreQuotaBlockedUntil = 0;

function isFirestoreQuotaBlocked(): boolean {
  return Date.now() < firestoreQuotaBlockedUntil;
}

function handleFirestoreWriteError(err: any): void {
  const msg = String(err?.code || err?.message || err || '').toLowerCase();
  if (msg.includes('resource-exhausted') || msg.includes('quota')) {
    // Cool down cloud write attempts for 5 minutes to prevent endless pending batch accumulation
    firestoreQuotaBlockedUntil = Date.now() + 5 * 60 * 1000;
  }
}

function cleanupCorruptFirestoreIndexedDb(): void {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') return;
  try {
    const anyIdb = indexedDB as any;
    if (typeof anyIdb.databases === 'function') {
      Promise.resolve(anyIdb.databases())
        .then((dbs: Array<{ name?: string }>) => {
          if (!Array.isArray(dbs)) return;
          for (const d of dbs) {
            if (d?.name && d.name.startsWith('firestore/')) {
              try {
                indexedDB.deleteDatabase(d.name);
              } catch {}
            }
          }
        })
        .catch(() => {});
    }
  } catch {}
}

// Use in-memory Firestore cache (crmStorage IndexedDB + Express server storage handle durable persistence)
// so stuck offline Firestore mutation queues (e.g. quota-exhausted batchId loops / b815) never freeze tabs.
export const db = (() => {
  if (typeof window !== 'undefined') {
    pruneLegacyStorageKeys();
    cleanupCorruptFirestoreIndexedDb();
    try {
      return initializeFirestore(app, {
        localCache: memoryLocalCache()
      });
    } catch (_) {
      return getFirestore(app);
    }
  }
  return getFirestore(app);
})();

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
  const originalCommit = batch.commit.bind(batch);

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

  batch.commit = async () => {
    if (isFirestoreQuotaBlocked()) return;
    try {
      return await originalCommit();
    } catch (err) {
      handleFirestoreWriteError(err);
      throw err;
    }
  };

  return batch;
};

/**
 * Safe wrapper for setDoc
 */
export const setDoc = async (documentRef: any, data: any, options?: any) => {
  if (isFirestoreQuotaBlocked()) return;
  try {
    const cleanData = sanitizeForFirestore(data);
    return options ? await rawSetDoc(documentRef, cleanData, options) : await rawSetDoc(documentRef, cleanData);
  } catch (err) {
    handleFirestoreWriteError(err);
    console.warn('[Firebase safeSetDoc] Prevented setDoc error:', err);
  }
};

/**
 * Safe wrapper for addDoc
 */
export const addDoc = async (reference: any, data: any) => {
  if (isFirestoreQuotaBlocked()) {
    throw new Error('Firestore quota cooldown active');
  }
  try {
    const cleanData = sanitizeForFirestore(data);
    return await rawAddDoc(reference, cleanData);
  } catch (err) {
    handleFirestoreWriteError(err);
    console.warn('[Firebase safeAddDoc] Prevented addDoc error:', err);
    throw err;
  }
};

/**
 * Safe wrapper for updateDoc
 */
export const updateDoc = async (documentRef: any, dataOrField: any, ...moreFieldsAndValues: any[]) => {
  if (isFirestoreQuotaBlocked()) return;
  try {
    if (typeof dataOrField === 'object' && dataOrField !== null) {
      const cleanData = sanitizeForFirestore(dataOrField);
      return await (rawUpdateDoc as any)(documentRef, cleanData, ...moreFieldsAndValues);
    }
    return await (rawUpdateDoc as any)(documentRef, dataOrField, ...moreFieldsAndValues);
  } catch (err) {
    handleFirestoreWriteError(err);
    console.warn('[Firebase safeUpdateDoc] Prevented updateDoc error:', err);
  }
};

export { collection, doc, getDocs, onSnapshot, deleteDoc, deleteField, query, where, limit, orderBy };

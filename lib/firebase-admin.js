// lib/firebase-admin.js - Server-side Firebase Admin SDK (bypasses Security Rules securely on server)
// Falls back to client SDK only when FIREBASE_SERVICE_ACCOUNT_KEY is not yet configured (zero-downtime migration).
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getFirestore as getAdminFirestore } from "firebase-admin/firestore";
import { db as clientDb, isFirebaseConfigured } from "@/lib/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";

export const PUBLIC_CMS_KEYS = [
  "siteSettings",
  "serviceCategories",
  "services",
  "pricingPlans",
  "pricingRetainers",
  "caseStudies",
  "testimonials",
  "blogPosts",
  "faqs",
  "processSteps",
  "freeTools",
  "backlinkCalculator",
];

let cachedAdminDb = null;
let initAttempted = false;

function parseServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
  if (!raw) return null;

  // Support either raw JSON string or base64-encoded JSON string
  try {
    return JSON.parse(raw);
  } catch {
    try {
      const decoded = Buffer.from(raw, "base64").toString("utf8");
      return JSON.parse(decoded);
    } catch (err) {
      console.error("[firebase-admin] Invalid FIREBASE_SERVICE_ACCOUNT_KEY format:", err.message);
      return null;
    }
  }
}

export function getAdminDb() {
  if (cachedAdminDb) return cachedAdminDb;
  if (initAttempted) return null;
  initAttempted = true;

  const serviceAccount = parseServiceAccount();
  if (!serviceAccount) return null;

  try {
    const existing = getApps().find((a) => a.name === "admin");
    const app = existing || initializeApp({ credential: cert(serviceAccount) }, "admin");
    cachedAdminDb = getAdminFirestore(app);
    return cachedAdminDb;
  } catch (err) {
    console.error("[firebase-admin] Initialization failed:", err.message);
    return null;
  }
}

export function isAdminFirestoreConfigured() {
  return Boolean(getAdminDb());
}

export function isServerFirestoreAvailable() {
  return Boolean(getAdminDb() || (isFirebaseConfigured() && clientDb));
}

/**
 * Read a single document from `cms_content/{key}` using Admin SDK (preferred) or client SDK fallback.
 * Returns `{ exists: boolean, value: any, backend: "admin" | "client" | "none" }`.
 */
export async function readCmsDoc(key) {
  const adminDb = getAdminDb();
  if (adminDb) {
    const snap = await adminDb.collection("cms_content").doc(key).get();
    if (snap.exists && snap.data()?.value !== undefined) {
      return { exists: true, value: snap.data().value, backend: "admin" };
    }
    return { exists: false, value: undefined, backend: "admin" };
  }

  if (isFirebaseConfigured() && clientDb) {
    const docRef = doc(clientDb, "cms_content", key);
    const snap = await getDoc(docRef);
    if (snap.exists() && snap.data()?.value !== undefined) {
      return { exists: true, value: snap.data().value, backend: "client" };
    }
    return { exists: false, value: undefined, backend: "client" };
  }

  return { exists: false, value: undefined, backend: "none" };
}

/**
 * Write a single document to `cms_content/{key}` using Admin SDK (preferred) or client SDK fallback.
 */
export async function writeCmsDoc(key, value) {
  const payload = { value, updatedAt: new Date().toISOString() };
  const adminDb = getAdminDb();
  if (adminDb) {
    await adminDb.collection("cms_content").doc(key).set(payload);
    return "admin";
  }

  if (isFirebaseConfigured() && clientDb) {
    const docRef = doc(clientDb, "cms_content", key);
    await setDoc(docRef, payload);
    return "client";
  }

  return "none";
}

/**
 * Read multiple explicit documents from `cms_content` by key allowlist (no collection enumeration).
 */
export async function readCmsDocsByKeys(keys) {
  const results = {};
  const entries = await Promise.all(
    keys.map(async (key) => {
      try {
        const res = await readCmsDoc(key);
        return [key, res];
      } catch (err) {
        console.warn(`[firestore] Failed reading cms_content/${key}:`, err.message);
        return [key, { exists: false, value: undefined }];
      }
    })
  );

  for (const [key, res] of entries) {
    if (res.exists && res.value !== undefined) {
      results[key] = res.value;
    }
  }
  return results;
}


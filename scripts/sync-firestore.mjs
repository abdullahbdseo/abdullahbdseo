import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, doc, setDoc } from "firebase/firestore";
import fs from "fs";
import path from "path";

function loadLocalEnv() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match && !process.env[match[1].trim()]) {
      process.env[match[1].trim()] = match[2].trim();
    }
  }
}
loadLocalEnv();

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(app);

async function sync() {
  const cmsPath = path.join(process.cwd(), "lib", "cms-data.json");
  const raw = fs.readFileSync(cmsPath, "utf-8");
  const cmsData = JSON.parse(raw);

  console.log("Syncing caseStudies to Firebase Firestore...");
  const docRef = doc(db, "cms_content", "caseStudies");
  await setDoc(docRef, {
    value: cmsData.caseStudies,
    updatedAt: new Date().toISOString()
  });
  console.log(`Synced ${cmsData.caseStudies.length} case studies successfully!`);
  process.exit(0);
}

sync().catch(err => {
  console.error("Firestore sync error:", err);
  process.exit(1);
});

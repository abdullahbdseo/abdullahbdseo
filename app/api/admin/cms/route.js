import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import {
  PUBLIC_CMS_KEYS,
  readCmsDocsByKeys,
  writeCmsDoc,
  isServerFirestoreAvailable,
} from "@/lib/firebase-admin";
import { verifyAdminAuth } from "@/lib/auth-guard";

const CMS_JSON_FILE = path.join(process.cwd(), "lib", "cms-data.json");
const DATA_JS_FILE = path.join(process.cwd(), "lib", "data.js");

function checkAuth(request) {
  return verifyAdminAuth(request);
}

function readCMSData() {
  if (fs.existsSync(CMS_JSON_FILE)) {
    const raw = fs.readFileSync(CMS_JSON_FILE, "utf-8");
    return JSON.parse(raw);
  }
  return {
    siteSettings: {},
    serviceCategories: [],
    services: [],
    caseStudies: [],
    testimonials: [],
    blogPosts: [],
    faqs: [],
    processSteps: [],
    pricingPlans: [],
    pricingRetainers: [],
    freeTools: [],
    backlinkCalculator: null,
  };
}

function writeCMSData(data) {
  fs.writeFileSync(CMS_JSON_FILE, JSON.stringify(data, null, 2), "utf-8");
}

function rebuildDataJs(data) {
  const lines = [];
  lines.push(`// lib/data.js - Central Data Store`);
  lines.push(`// Last updated by CMS Admin: ${new Date().toISOString()}`);
  lines.push(``);

  const sections = [
    ["siteSettings", data.siteSettings],
    ["serviceCategories", data.serviceCategories],
    ["services", data.services],
    ["pricingRetainers", data.pricingRetainers || data.pricingPlans],
    ["caseStudies", data.caseStudies],
    ["testimonials", data.testimonials],
    ["blogPosts", data.blogPosts],
    ["faqs", data.faqs],
    ["processSteps", data.processSteps],
    ["pricingPlans", data.pricingPlans],
    ["freeTools", data.freeTools],
    ["backlinkCalculator", data.backlinkCalculator],
  ];

  for (const [name, value] of sections) {
    if (value !== undefined && value !== null) {
      lines.push(`export const ${name} = ${serializeJS(value, 0)};`);
      lines.push(``);
    }
  }

  return lines.join("\n");
}

function serializeJS(val, depth) {
  const indent = "  ".repeat(depth);
  const childIndent = "  ".repeat(depth + 1);

  if (val === null || val === undefined) return "null";
  if (typeof val === "boolean") return String(val);
  if (typeof val === "number") return String(val);

  if (typeof val === "string") {
    if (val.includes("\n") || val.includes("<") || val.includes(">") || val.includes('"')) {
      const escaped = val.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
      return `\`${escaped}\``;
    }
    return JSON.stringify(val);
  }

  if (Array.isArray(val)) {
    if (val.length === 0) return "[]";
    const items = val.map((item) => `${childIndent}${serializeJS(item, depth + 1)}`).join(",\n");
    return `[\n${items}\n${indent}]`;
  }

  if (typeof val === "object") {
    const keys = Object.keys(val);
    if (keys.length === 0) return "{}";
    const entries = keys.map((k) => `${childIndent}${k}: ${serializeJS(val[k], depth + 1)}`).join(",\n");
    return `{\n${entries}\n${indent}}`;
  }

  return JSON.stringify(val);
}

// GET: Return CMS content documents (excludes sensitive admin_credentials / PII docs)
export async function GET(request) {
  if (!checkAuth(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const localData = readCMSData();

    if (isServerFirestoreAvailable()) {
      try {
        const cloudDocs = await readCmsDocsByKeys(PUBLIC_CMS_KEYS);
        if (Object.keys(cloudDocs).length > 0) {
          const cloudData = { ...localData, ...cloudDocs };

          if (Array.isArray(cloudData.freeTools) && Array.isArray(localData.freeTools)) {
            const existingSlugs = new Set(cloudData.freeTools.map((t) => t.slug));
            localData.freeTools.forEach((defaultTool) => {
              if (!existingSlugs.has(defaultTool.slug)) {
                cloudData.freeTools.push(defaultTool);
              }
            });
          }

          if (!cloudData.backlinkCalculator && localData.backlinkCalculator) {
            cloudData.backlinkCalculator = localData.backlinkCalculator;
          }

          return NextResponse.json({ success: true, data: cloudData, source: "firestore" });
        }
      } catch (fbErr) {
        console.warn("Firestore fetch error, falling back to local:", fbErr.message);
      }
    }

    return NextResponse.json({ success: true, data: localData, source: "local" });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

// POST: Update CMS content section (uses Firebase Admin SDK when configured)
export async function POST(request) {
  if (!checkAuth(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { section, value } = body;

    // Never allow modifying admin_credentials or operational docs via generic CMS endpoint
    if (section && !PUBLIC_CMS_KEYS.includes(section)) {
      return NextResponse.json({ error: `Invalid or protected CMS section: ${section}` }, { status: 400 });
    }

    const currentData = readCMSData();
    const updates = {};

    if (section && value !== undefined) {
      currentData[section] = value;
      updates[section] = value;
    } else if (body.data && typeof body.data === "object") {
      for (const key of Object.keys(body.data)) {
        if (PUBLIC_CMS_KEYS.includes(key)) {
          currentData[key] = body.data[key];
          updates[key] = body.data[key];
        }
      }
    }

    // 1. Write to Firebase Cloud Firestore (Admin SDK when configured)
    let savedToCloud = false;
    if (isServerFirestoreAvailable() && Object.keys(updates).length > 0) {
      try {
        for (const [key, val] of Object.entries(updates)) {
          const backend = await writeCmsDoc(key, val);
          if (backend !== "none") savedToCloud = true;
        }
      } catch (fbErr) {
        console.warn("Firestore save error:", fbErr.message);
      }
    }

    // 2. Write JSON file (local disk)
    try {
      writeCMSData(currentData);
    } catch (fsErr) {
      console.warn("Could not update cms-data.json on disk (e.g. read-only serverless):", fsErr.message);
    }

    // 3. Rebuild data.js (best effort)
    try {
      const newDataJs = rebuildDataJs(currentData);
      fs.writeFileSync(DATA_JS_FILE, newDataJs, "utf-8");
    } catch (writeErr) {
      console.warn("Could not update data.js:", writeErr.message);
    }

    return NextResponse.json({
      success: true,
      message: `${section || "Data"} updated and saved successfully!${savedToCloud ? " (Synced to Firestore)" : ""}`,
      cloudSynced: savedToCloud,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

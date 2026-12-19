// lib/auth-guard.js - Centralized Server-Side Security Guard for Administrative Endpoints
import crypto from "crypto";

function getServerSecret() {
  const secret = process.env.CMS_SECRET_TOKEN?.trim();
  if (secret) return secret;
  // Never allow a publicly known hardcoded signing secret in production runtime
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    return null;
  }
  return "dev_only_local_ephemeral_secret";
}

function safeEqualString(a, b) {
  const hashA = crypto.createHash("sha256").update(String(a)).digest();
  const hashB = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Sign an admin session payload
 */
export function createSessionToken(username) {
  const secret = getServerSecret();
  if (!secret) {
    throw new Error("CMS_SECRET_TOKEN is not configured on the server.");
  }

  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      user: username,
      role: "admin",
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days validity
    })
  ).toString("base64url");

  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest("base64url");

  return `${header}.${payload}.${signature}`;
}

/**
 * Verify a session token or secret header
 */
export function verifySessionToken(token) {
  if (!token || typeof token !== "string") return false;

  const secret = getServerSecret();
  if (!secret) return false;

  // Direct secret token match (for internal scripts or cron jobs)
  if (process.env.CMS_SECRET_TOKEN && safeEqualString(token, process.env.CMS_SECRET_TOKEN.trim())) {
    return true;
  }

  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [header, payload, signature] = parts;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest("base64url");

  if (!safeEqualString(signature, expectedSig)) return false;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8"));
    if (data.exp && Date.now() > data.exp) {
      return false; // Expired
    }
    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Verify administrative request from Request object
 * Checks HTTP-only cookie, Authorization Bearer, x-admin-token, or x-cms-token header
 */
export function verifyAdminAuth(request) {
  if (!request) return false;

  // 1. Check HTTP-Only Cookie
  let cookieToken = null;
  if (typeof request.cookies?.get === "function") {
    cookieToken = request.cookies.get("admin_session")?.value;
  } else {
    const cookieHeader = request.headers.get("cookie") || "";
    const match = cookieHeader.match(/admin_session=([^;]+)/);
    if (match) cookieToken = match[1];
  }

  if (cookieToken && verifySessionToken(cookieToken)) {
    return true;
  }

  // 2. Check Custom Headers (API / CMS hooks)
  const xAdminToken = request.headers.get("x-admin-token");
  if (xAdminToken && verifySessionToken(xAdminToken)) {
    return true;
  }

  const xCmsToken = request.headers.get("x-cms-token");
  if (xCmsToken && verifySessionToken(xCmsToken)) {
    return true;
  }

  // 3. Check Authorization header
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearerToken = authHeader.slice(7).trim();
    if (verifySessionToken(bearerToken)) {
      return true;
    }
  }

  return false;
}

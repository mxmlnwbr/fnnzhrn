#!/usr/bin/env node
/**
 * Submits the app's current version for App Review through the App Store Connect API: the step EAS
 * Submit leaves out. It creates the version in App Store Connect if needed, waits until the build
 * EAS uploaded has been processed, picks it, sets "Was ist neu" and submits the version for review.
 *
 * Run from mobile/ (see the release section of README.md):
 *   infisical run --env=prod --path=/app-store -- node scripts/submit-review.mjs [--dry-run]
 *
 * Needs ASC_KEY_ID, ASC_ISSUER_ID and ASC_PRIVATE_KEY (the .p8 file's contents) of an App Store
 * Connect team key with the App Manager role. The version comes from app.json, the release notes from
 * store/whats-new/<version>.txt. Without a build number (--build 8) it takes the newest build of that
 * version. --dry-run shows what it would do and changes nothing.
 */
import { createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";

const APP_ID = "6839550823";
const API = "https://api.appstoreconnect.apple.com";
/** How long to wait for Apple to process an uploaded build. */
const BUILD_WAIT_MINUTES = 45;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const buildArg = args.includes("--build") ? args[args.indexOf("--build") + 1] : undefined;

const here = new URL("..", import.meta.url);
const version = JSON.parse(readFileSync(new URL("app.json", here), "utf8")).expo.version;
let whatsNew;
try {
  whatsNew = readFileSync(new URL(`store/whats-new/${version}.txt`, here), "utf8").trim();
} catch {
  fail(`store/whats-new/${version}.txt fehlt: schreib zuerst, was in ${version} neu ist.`);
}
if (whatsNew.length > 4000) fail("«Was ist neu» ist länger als 4000 Zeichen.");

for (const name of ["ASC_KEY_ID", "ASC_ISSUER_ID", "ASC_PRIVATE_KEY"])
  if (!process.env[name]) fail(`${name} fehlt. Starte das Script mit infisical run (siehe oben).`);

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const log = (message) => console.log(`• ${message}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A 20-minute ES256 token for the App Store Connect API. */
function token() {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: "ES256", kid: process.env.ASC_KEY_ID, typ: "JWT" });
  const body = b64({ iss: process.env.ASC_ISSUER_ID, iat: now, exp: now + 1200, aud: "appstoreconnect-v1" });
  const key = createPrivateKey(process.env.ASC_PRIVATE_KEY.replace(/\\n/g, "\n"));
  const signature = sign("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" });
  return `${head}.${body}.${signature.toString("base64url")}`;
}

async function api(method, path, data) {
  if (dryRun && method !== "GET") {
    log(`(dry run) ${method} ${path}`);
    return { data: { id: "dry-run", attributes: {} } };
  }
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: data ? JSON.stringify({ data }) : undefined,
  });
  if (res.status === 204) return {};
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errors = (json.errors ?? []).map((e) => `${e.title}: ${e.detail}`).join("\n  ");
    fail(`${method} ${path} → ${res.status}\n  ${errors}`);
  }
  return json;
}

const rel = (type, id) => ({ data: { type, id } });

// 1. The version in App Store Connect, created from the previous one when it isn't there yet.
const versions = await api("GET", `/v1/apps/${APP_ID}/appStoreVersions?filter[platform]=IOS&filter[versionString]=${version}`);
let appVersion = versions.data[0];
if (appVersion) {
  const state = appVersion.attributes.appStoreState ?? appVersion.attributes.appVersionState;
  log(`Version ${version} gibt es schon (${state}).`);
  if (!["PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED"].includes(state))
    fail(`Version ${version} ist im Zustand ${state} und lässt sich nicht einreichen. Erhöhe die Version in app.json.`);
} else {
  log(`Lege Version ${version} an.`);
  appVersion = (
    await api("POST", "/v1/appStoreVersions", {
      type: "appStoreVersions",
      attributes: { platform: "IOS", versionString: version, releaseType: "AFTER_APPROVAL" },
      relationships: { app: rel("apps", APP_ID) },
    })
  ).data;
}

// 2. The build, once Apple has processed it.
let build;
for (let waited = 0; ; waited++) {
  const filter = `filter[app]=${APP_ID}&filter[preReleaseVersion.version]=${version}${buildArg ? `&filter[version]=${buildArg}` : ""}`;
  build = (await api("GET", `/v1/builds?${filter}&sort=-uploadedDate&limit=1`)).data[0];
  const state = build?.attributes.processingState;
  if (state === "VALID") break;
  if (state === "FAILED" || state === "INVALID") fail(`Build ${build.attributes.version} ist ${state}.`);
  if (waited >= BUILD_WAIT_MINUTES) fail(`Nach ${BUILD_WAIT_MINUTES} Minuten noch kein verarbeiteter Build für ${version}.`);
  if (waited === 0) log(build ? `Warte, bis Apple Build ${build.attributes.version} verarbeitet hat …` : `Warte auf einen Build für ${version} …`);
  await sleep(60_000);
}
log(`Build ${build.attributes.version} ist bereit.`);
if (build.attributes.usesNonExemptEncryption == null)
  await api("PATCH", `/v1/builds/${build.id}`, { type: "builds", id: build.id, attributes: { usesNonExemptEncryption: false } });
await api("PATCH", `/v1/appStoreVersions/${appVersion.id}/relationships/build`, { type: "builds", id: build.id });

// 3. "Was ist neu" in every language of the listing.
const localizations = dryRun && appVersion.id === "dry-run" ? { data: [] } : await api("GET", `/v1/appStoreVersions/${appVersion.id}/appStoreVersionLocalizations`);
for (const l of localizations.data) {
  await api("PATCH", `/v1/appStoreVersionLocalizations/${l.id}`, { type: "appStoreVersionLocalizations", id: l.id, attributes: { whatsNew } });
  log(`«Was ist neu» gesetzt (${l.attributes.locale}).`);
}

// 4. Into a review submission, and off to Apple.
const open = await api("GET", `/v1/reviewSubmissions?filter[app]=${APP_ID}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW`);
const submission =
  open.data[0] ??
  (await api("POST", "/v1/reviewSubmissions", {
    type: "reviewSubmissions",
    attributes: { platform: "IOS" },
    relationships: { app: rel("apps", APP_ID) },
  })).data;
const items = submission.id === "dry-run" ? { data: [] } : await api("GET", `/v1/reviewSubmissions/${submission.id}/items?include=appStoreVersion`);
if (!items.data.some((i) => i.relationships?.appStoreVersion?.data?.id === appVersion.id))
  await api("POST", "/v1/reviewSubmissionItems", {
    type: "reviewSubmissionItems",
    relationships: { reviewSubmission: rel("reviewSubmissions", submission.id), appStoreVersion: rel("appStoreVersions", appVersion.id) },
  });
await api("PATCH", `/v1/reviewSubmissions/${submission.id}`, { type: "reviewSubmissions", id: submission.id, attributes: { submitted: true } });

console.log(
  dryRun
    ? `\n(dry run) ${version} (${build.attributes.version}) würde jetzt zur Prüfung gehen.`
    : `\n✓ ${version} (${build.attributes.version}) ist zur Prüfung eingereicht. Nach der Freigabe erscheint sie automatisch im App Store.`,
);

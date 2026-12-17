// Encrypts the built app (build/index.html) behind a shared password and writes the gate page to index.html.
// Usage: NOSCE_PASSWORD=... node tools/encrypt.js
// AES-256-GCM, key from PBKDF2-SHA256 (200,000 rounds). The password is never stored in the repo.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = path.join(__dirname, "..");
// Same normalising as the gate: case and extra spaces do not matter.
const pw = (process.env.NOSCE_PASSWORD || "").trim().replace(/\s+/g, " ").toLowerCase();
if (!pw) { console.error("Set NOSCE_PASSWORD"); process.exit(1); }
const plain = fs.readFileSync(path.join(root, "build", "index.html"));
const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), rounds = 200000;
const key = crypto.pbkdf2Sync(pw, salt, rounds, 32, "sha256");
const c = crypto.createCipheriv("aes-256-gcm", key, iv);
const ct = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);
const payload = JSON.stringify({ s: salt.toString("base64"), i: iv.toString("base64"), r: rounds, d: ct.toString("base64") });
let gate = fs.readFileSync(path.join(__dirname, "gate.html"), "utf8");
gate = gate.replace("__PAYLOAD__", () => payload);
fs.writeFileSync(path.join(root, "index.html"), gate);
console.log("encrypted", plain.length, "bytes ->", path.join(root, "index.html"));

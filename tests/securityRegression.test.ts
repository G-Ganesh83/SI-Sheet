import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { sanitizeHttpUrl } from "../src/utils/url";

const rootDir = process.cwd();

// 1. URL Sanitizer blocks unsafe schemes while preserving valid HTTP/HTTPS links
assert.equal(
  sanitizeHttpUrl("https://leetcode.com/problems/two-sum/"),
  "https://leetcode.com/problems/two-sum/"
);
assert.equal(sanitizeHttpUrl("http://example.com/problem"), "http://example.com/problem");
assert.equal(sanitizeHttpUrl("  https://lh3.googleusercontent.com/a/avatar  "), "https://lh3.googleusercontent.com/a/avatar");
assert.equal(sanitizeHttpUrl("javascript:alert(1)"), "#");
assert.equal(sanitizeHttpUrl("JAVASCRIPT:alert(1)"), "#");
assert.equal(sanitizeHttpUrl("data:text/html,<script>alert(1)</script>"), "#");
assert.equal(sanitizeHttpUrl("vbscript:msgbox(1)"), "#");
assert.equal(sanitizeHttpUrl("file:///etc/passwd"), "#");
assert.equal(sanitizeHttpUrl(""), "#");
assert.equal(sanitizeHttpUrl(null), "#");
console.log("PASS: sanitizeHttpUrl enforces http/https schemes only");

// 2. No dangerouslySetInnerHTML in frontend source
const srcFiles: string[] = [];
function collectTs(dir: string) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectTs(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) srcFiles.push(full);
  }
}
collectTs(path.join(rootDir, "src"));
for (const file of srcFiles) {
  const content = fs.readFileSync(file, "utf8");
  assert.equal(
    /dangerouslySetInnerHTML/.test(content),
    false,
    `Unexpected dangerouslySetInnerHTML in ${path.relative(rootDir, file)}`
  );
}
console.log("PASS: zero dangerouslySetInnerHTML sinks in src/");

// 3. CSP inline script hash matches index.html and excludes unsafe-inline in script-src
const indexHtml = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
const vercelConfig = JSON.parse(fs.readFileSync(path.join(rootDir, "vercel.json"), "utf8"));
const scriptMatches = [...indexHtml.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  .map((m) => m[1])
  .filter((s) => s.trim().length > 0);
assert.equal(scriptMatches.length, 1, "Expected exactly 1 inline script in index.html");
const expectedHash = `sha256-${crypto.createHash("sha256").update(scriptMatches[0], "utf8").digest("base64")}`;

const allHeaders = vercelConfig.headers?.[0]?.headers ?? [];
const cspHeader = allHeaders.find((h: { key: string; value: string }) => h.key === "Content-Security-Policy")?.value ?? "";
const scriptSrcDirective = cspHeader
  .split(";")
  .map((d: string) => d.trim())
  .find((d: string) => d.startsWith("script-src "));
assert(scriptSrcDirective, "Missing script-src directive in vercel.json CSP");
assert(!scriptSrcDirective.includes("'unsafe-inline'"), "script-src must not allow 'unsafe-inline'");
assert(!scriptSrcDirective.includes("'unsafe-eval'"), "script-src must not allow 'unsafe-eval'");
assert(scriptSrcDirective.includes(`'${expectedHash}'`), `script-src missing exact inline hash '${expectedHash}'`);
console.log("PASS: vercel.json CSP script-src strictly pins inline theme script SHA-256 hash");

// 4. .env.example contains placeholders only
const envExample = fs.readFileSync(path.join(rootDir, ".env.example"), "utf8");
assert(!/\beyJ[A-Za-z0-9_-]{10,}\./.test(envExample), ".env.example must not contain real JWTs");
assert(!/\bsb_secret_/.test(envExample), ".env.example must not contain secret keys");
console.log("PASS: .env.example contains placeholders only");

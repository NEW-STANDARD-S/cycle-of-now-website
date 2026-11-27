#!/usr/bin/env node
/*
 * Adds a content hash to every /assets/ link in the site's HTML:
 *   href="/assets/css/style.css"  →  href="/assets/css/style.css?v=1a2b3c4d"
 *
 * Hostinger's CDN keeps old copies of files whose URL doesn't change, so every
 * changed CSS/JS/font must get a new URL. Run after editing anything in assets/:
 *
 *   node tools/version-assets.mjs
 *
 * tools/build-handbook.mjs runs it too. Unchanged files keep their hash.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['.git', 'node_modules', 'tools', 'content']);
const LINK = /((?:href|src)=")(\/assets\/[^"?#]+)(?:\?v=[^"#]*)?(")/g;

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (SKIP.has(d.name) || d.name.startsWith('.')) return [];
    const p = path.join(dir, d.name);
    return d.isDirectory() ? htmlFiles(p) : d.name.endsWith('.html') ? [p] : [];
  });
}

const hashes = new Map();
function hashOf(assetPath) {
  if (!hashes.has(assetPath)) {
    const file = path.join(ROOT, assetPath);
    hashes.set(assetPath, fs.existsSync(file)
      ? crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 8)
      : null);
  }
  return hashes.get(assetPath);
}

export function versionAssets() {
  const missing = new Set();
  let changed = 0;
  for (const file of htmlFiles(ROOT)) {
    const before = fs.readFileSync(file, 'utf8');
    const after = before.replace(LINK, (m, pre, asset, post) => {
      const h = hashOf(asset);
      if (!h) { missing.add(asset); return m; }
      return `${pre}${asset}?v=${h}${post}`;
    });
    if (after !== before) { fs.writeFileSync(file, after); changed++; }
  }
  missing.forEach((a) => console.warn(`warning: ${a} is linked but does not exist`));
  return changed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const n = versionAssets();
  console.log(`Versioned asset links: ${n} file(s) updated`);
}

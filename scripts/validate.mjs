import fs from 'node:fs';
import assert from 'node:assert/strict';
const html = fs.readFileSync('index.html', 'utf8');
const scripts = [...html.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)]
  .map(match => match[1]).filter(source => source.trim());
assert.ok(scripts.length >= 2, 'expected inline scripts in index.html');
for (const source of scripts) new Function(source);
JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
new Function(fs.readFileSync('sw.js', 'utf8'));
await import('../worker/index.mjs');
const ids = [...html.matchAll(/\\bid=["']([^"']+)["']/g)].map(match => match[1]);
assert.equal(ids.length, new Set(ids).size, 'duplicate HTML id found');
assert.match(html, /DIRECTORY_API\\s*=\\s*'https:\\/\\/saras-caller-directory\\.leosinrx\\.workers\\.dev\\/v1\\/publish'/);
console.log('Static validation passed.');

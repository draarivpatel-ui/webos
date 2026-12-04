import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const html = read('index.html');
const script = read('script.js');
const css = read('style.css');

function withoutApprovedSocialUrls(source) {
  const baseUrl = 'https://aariv.xyz/webos/';
  const imageUrl = `${baseUrl}docs/og-preview.png`;
  return source.replace(/<meta\b[^>]*>/g, (tag) => {
    let cleaned = tag;
    if (tag.includes('property="og:url"')) cleaned = cleaned.split(`content="${baseUrl}"`).join('content=""');
    if (tag.includes('property="og:image"') || tag.includes('name="twitter:image"')) {
      cleaned = cleaned.split(`content="${imageUrl}"`).join('content=""');
    }
    return cleaned;
  });
}

test('script.js parses as JavaScript', () => {
  const run = spawnSync(process.execPath, ['--check', 'script.js'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr || run.stdout);
});

test('the entry page wires local assets without inline scripts', () => {
  assert.match(html, /<link rel="stylesheet" href="style\.css">/);
  assert.match(html, /<script src="script\.js"><\/script>/);
  assert.ok(!/<script(?![^>]*\bsrc=)/.test(html));
  assert.ok(html.includes('<div id="desktop" hidden>'));
  assert.ok(html.includes('<nav id="icons" aria-label="Apps"></nav>'));
});

test('runtime files make no external network requests', () => {
  for (const [rel, src] of [['index.html', html], ['script.js', script], ['style.css', css]]) {
    const withoutNamespaces = withoutApprovedSocialUrls(src).replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '');
    assert.ok(!/https?:\/\//.test(withoutNamespaces), `${rel} has an external URL`);
    assert.ok(!/@import|url\(\s*['"]?(?!data:)/.test(src), `${rel} loads an external resource`);
  }
  assert.ok(!/fetch\s*\(|XMLHttpRequest|EventSource|WebSocket|navigator\.sendBeacon/.test(script));
});

test('the app registry has unique ids and covers the documented desktop apps', () => {
  const entries = [...script.matchAll(/Apps\.push\(\{\s*\n\s*id: "([^"]+)", name: "([^"]+)"/g)];
  const ids = entries.map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ['about', 'files', 'notes', 'editor', 'music', 'terminal', 'paint', 'sysmon', 'settings']) {
    assert.ok(ids.includes(id), `${id} is registered`);
  }
  assert.ok(ids.length >= 9);
});

test('the window manager keeps dialog semantics, focus, drag bounds and cleanup hooks', () => {
  assert.match(script, /el\.setAttribute\("role", "dialog"\)/);
  assert.match(script, /el\.setAttribute\("aria-label", app\.name\)/);
  assert.match(script, /function raise\(el\)/);
  assert.match(script, /Math\.max\(oy \+ e\.clientY - sy, 34\)/);
  assert.match(script, /cleanup: typeof cleanup === "function" \? cleanup : null/);
  assert.match(script, /if \(w\.cleanup\) w\.cleanup\(\)/);
  assert.match(script, /openWindows\.delete\(id\)/);
});

test('the shared localStorage file system contract is present', () => {
  assert.match(script, /localStorage\.getItem\("aarivos:" \+ k\)/);
  assert.match(script, /localStorage\.setItem\("aarivos:" \+ k, JSON\.stringify\(v\)\)/);
  assert.match(script, /if \(store\.get\("fs", null\) === null\) store\.set\("fs", defaultFS\)/);
  assert.match(script, /fs\["notes\.txt"\] = ta\.value/);
  assert.match(script, /fs\[fname\] = ta\.value/);
  assert.match(script, /k\.startsWith\("aarivos:"\)/);
});

test('interactive apps expose keyboard and meter accessibility hooks', () => {
  assert.match(script, /el\.setAttribute\("role", "button"\)/);
  assert.match(script, /aria-label", "open " \+ app\.name/);
  assert.match(script, /if \(e\.key === "Enter" \|\| e\.key === " "\)/);
  assert.match(script, /role="meter" aria-valuemin="0" aria-valuemax="100"/);
  assert.match(script, /aria-label="Oscillator wave"/);
  assert.match(script, /aria-label="File contents"/);
});

test('repository text files avoid Unicode dashes and machine-local paths', () => {
  const files = ['index.html', 'script.js', 'style.css', 'README.md', 'SECURITY.md', 'package.json', 'tests/static-integrity.test.mjs'];
  for (const rel of files) {
    const src = read(rel);
    assert.ok(!/[\u2013\u2014]/.test(src), `${rel} has an em dash or en dash`);
    assert.ok(!/\/Users\/|~\/Hub|\/private\/tmp/.test(src), `${rel} has a machine-local path`);
  }
});

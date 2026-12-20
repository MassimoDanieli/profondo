// Release policy. Keep this independent of application dependencies.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash } from 'node:crypto';
const root = 'app';
const origin = 'https://profondo.massimodanieli.com';
const live = process.argv.includes('--live');
const read = path => readFileSync(path, 'utf8');
const policy = read('app/_headers').trim().replaceAll('\r\n', '\n');
const baseline = {
  "Content-Security-Policy": "default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'self' 'wasm-unsafe-eval' 'sha256-s2zwy5mVHfZVQ5sD+QCEDitJDZXmvIPK7PDOI0l4sWc='; script-src-attr 'none'; style-src 'self' 'sha256-25+HgydlBNzj355Mivf9c8SiOTxD9bRNeR+Ke9JeUVc='; style-src-attr 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; worker-src 'self'; media-src 'self' blob:",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(self), geolocation=(), midi=(self)"
};
const expected = Object.entries(baseline);
assert.equal(policy, ['/*', ...expected.map(([name, value]) => '  ' + name + ': ' + value)].join('\n'),
  'Review the browser policy and its tests together');

const pages = [["/", "index.html", "text/html"],
  ["/guide", "guide.html", "text/html"],
  ["/worklet.js", "worklet.js", "text/javascript"],
  ["/nam.wasm", "nam.wasm", "application/wasm"],
  ["/nam-loader-worker.js", "nam-loader-worker.js", "text/javascript"]];
function checkHtml(html, url) {
  assert.match(html, /<title>Profondo/);
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)=["']([^"']+)["']/gi)) {
    const asset = new URL(m[1], origin + url);
    if (asset.protocol === 'data:' && asset.href.startsWith('data:image/')) continue;
    assert.equal(asset.origin, origin, 'Page resources must be local');
  }
  if (url === '/guide') {
    for (const tag of ['script', 'style']) {
      const parts = html.split('<' + tag + '>');
      assert.equal(parts.length, 2);
      const value = parts[1].split('</' + tag + '>')[0];
      const hash = createHash('sha256').update(value).digest('base64');
      assert(baseline['Content-Security-Policy'].includes("'sha256-" + hash + "'"), 'Update guide CSP');
    }
  }
}

function checkSource() {
  for (const name of readdirSync('.github/workflows').filter(n => /\.ya?ml$/.test(n))) {
    const yaml = read('.github/workflows/' + name);
    for (const match of yaml.matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)/gm))
      assert.match(match[1], /^[\w./-]+@[0-9a-f]{40}$/, 'Pin actions to full commit IDs');
    assert.doesNotMatch(yaml, /^\s*pull_request_target\s*:/m);
  }
  const { packages } = JSON.parse(read('package-lock.json'));
  for (const [name, pkg] of Object.entries(packages)) {
    if (!name) continue;
    assert.equal(new URL(pkg.resolved).origin, 'https://registry.npmjs.org');
    assert.match(pkg.integrity, /^sha512-[A-Za-z0-9+/]+=*$/);
  }
  function checkFiles(dir) {
    for (const file of readdirSync(dir)) {
      const path = dir + '/' + file;
      const stat = lstatSync(path);
      assert(!stat.isSymbolicLink() && !file.startsWith('.'), 'No links or hidden files in the site');
      if (stat.isDirectory()) checkFiles(path);
      else assert(file === '_headers' || /\.(?:html|js|css|wasm|woff2|txt)$/i.test(file), 'Unexpected asset type: ' + file);
    }
  }
  checkFiles(root);
  for (const [url, file] of pages) {
    const data = readFileSync(root + '/' + file);
    assert(data.length > 0);
    if (file.endsWith('.html')) checkHtml(data.toString(), url);
  }
  assert.equal(read(root + '/_headers').trim().replaceAll('\r\n', '\n'), policy);
  console.log('Release policy passed: assets, workflow pins and browser rules');
}

async function checkLive() {
  for (const [url, file, mime] of pages) {
    const response = await fetch(origin + url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
    assert.equal(response.status, 200, url);
    for (const [name, value] of expected) assert.equal(response.headers.get(name), value, name + ' on ' + url);
    assert.equal(response.headers.get('content-type')?.split(';')[0], mime, url);
    const body = Buffer.from(await response.arrayBuffer());
    assert(body.length > 0);
    if (mime === 'text/html') checkHtml(body.toString(), url);
    if (file !== 'nam.wasm' || process.argv.includes('--artifact'))
      assert(body.equals(readFileSync('app/' + file)), 'Release mismatch: ' + url);
    console.log('Verified HTTPS', url, response.status);
  }
}

if (!live) checkSource();
else {
  for (let attempt = 1; ; attempt++) {
    try { await checkLive(); break; }
    catch (e) {
      if (attempt >= 5) throw e;
      console.warn('Waiting for deployment', attempt);
      await delay(15000);
    }
  }
}

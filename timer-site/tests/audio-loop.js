/*
 * Measures each background sound for audible loop artifacts.
 * Records a short-window loudness envelope for ~13 s and reports:
 *  - dip:    quietest 40 ms window vs its local 1 s average (1.0 = perfectly steady; a loop
 *            seam that fades to silence shows up as a deep dip, e.g. 0.2)
 *  - repeat: how strongly the sound's fine texture repeats at any lag between
 *            2 and 8 s (near 0 = no audible repetition; near 1 = exact repeat)
 * Run: node tests/audio-loop.js   (serves ./site itself)
 */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', 'site');
const T = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const server = http.createServer((q, r) => { let p = q.url.split('?')[0]; if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });

(async () => {
  await new Promise((r) => server.listen(0, r));
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.route(/^https:\/\/pagead2\.googlesyndication\.com\//, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await p.addInitScript(() => {
    const orig = AudioContext.prototype.createDynamicsCompressor;
    AudioContext.prototype.createDynamicsCompressor = function () {
      const c = orig.call(this);
      // Capture raw samples after the whole graph.
      const sp = this.createScriptProcessor(2048, 1, 1);
      window.__rec = []; window.__on = false;
      sp.onaudioprocess = (e) => { if (window.__on) window.__rec.push(Float32Array.from(e.inputBuffer.getChannelData(0))); };
      c.connect(sp); sp.connect(this.destination);
      window.__rate = this.sampleRate;
      return c;
    };
  });
  await p.goto('http://localhost:' + server.address().port + '/');
  await p.evaluate(() => localStorage.clear()); await p.reload();
  const sounds = process.argv.slice(2).length ? process.argv.slice(2) : ['rain', 'softrain', 'brown', 'waves', 'white', 'pink', 'green', 'forest'];
  const results = [];
  for (const s of sounds) {
    await p.selectOption('#soundSelect', s);
    await p.evaluate(() => TimerApp.audio.unlock());
    await p.evaluate((id) => { TimerApp.audio.setVolume(0.8); TimerApp.audio.startBackground(id); }, s);
    await p.waitForTimeout(2500);               // past the fade-in
    await p.evaluate(() => { window.__rec = []; window.__on = true; });
    await p.waitForTimeout(13000);
    const r = await p.evaluate(() => {
      window.__on = false;
      const n = window.__rec.reduce((a, x) => a + x.length, 0);
      const x = new Float32Array(n); let o = 0; for (const c of window.__rec) { x.set(c, o); o += c.length; }
      const rate = window.__rate, win = Math.round(rate * 0.04);
      const env = [];
      for (let i = 0; i + win <= x.length; i += win) { let s = 0; for (let j = 0; j < win; j++) s += x[i + j] * x[i + j]; env.push(Math.sqrt(s / win)); }
      const sorted = [...env].sort((a, b) => a - b), med = sorted[sorted.length >> 1];
      // Slow intended swells (gusts, waves) are removed with a 1 s moving average,
      // leaving only the fine texture where loop seams and repeats show up.
      const W = 25, avg = env.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - W >> 1); j < Math.min(env.length, i + (W >> 1)); j++) { s += env[j]; n++; } return s / n; });
      let dip = 1; for (let i = W; i < env.length - W; i++) dip = Math.min(dip, env[i] / avg[i]);
      const e = env.map((v, i) => v - avg[i]);
      const den = e.reduce((a, v) => a + v * v, 0);
      let best = 0, lagBest = 0;
      for (let lag = Math.round(2 / 0.04); lag <= Math.round(8 / 0.04) && lag < e.length / 2; lag++) {
        let s = 0; for (let i = 0; i + lag < e.length; i++) s += e[i] * e[i + lag];
        const c = s / den * e.length / (e.length - lag);
        if (c > best) { best = c; lagBest = lag * 0.04; }
      }
      return { dip: +dip.toFixed(2), repeat: +best.toFixed(2), at: +lagBest.toFixed(2), rms: +med.toFixed(3), seconds: +(x.length / rate).toFixed(1) };
    });
    await p.evaluate(() => TimerApp.audio.stopBackground(0.2));
    await p.waitForTimeout(500);
    results.push({ sound: s, ...r });
    console.log(s.padEnd(9), JSON.stringify(r));
  }
  await b.close(); server.close();
  const bad = results.filter((r) => r.dip < 0.5 || r.repeat > 0.3);
  console.log(bad.length ? 'LOOP ARTIFACTS: ' + bad.map((r) => r.sound).join(', ') : 'No audible loop artifacts detected');
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

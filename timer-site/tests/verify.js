/*
 * End-to-end verification for the static timer site.
 * Run: node tests/verify.js   (needs Playwright + Chromium available)
 * Serves ./site on a local port, drives it with a controllable clock.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', 'site');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

let passed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failures.push(name); console.log('  ✗ ' + name + (detail !== undefined ? '  → ' + JSON.stringify(detail) : '')); }
}

const MIN = 60000;

(async () => {
  await new Promise((r) => server.listen(0, r));
  const URL = 'http://localhost:' + server.address().port + '/';
  const browser = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const external = [];
  // The AdSense script is answered locally with an empty file, so tests don't
  // depend on Google or show real ads; other outside requests are recorded.
  const ADS = /^https:\/\/pagead2\.googlesyndication\.com\//;
  const adRequests = [];
  await ctx.route(ADS, (route) => { adRequests.push(route.request().url()); route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
  page.on('request', (r) => { if (!r.url().startsWith(URL) && !ADS.test(r.url())) external.push(r.url()); });

  await page.clock.install({ time: new Date('2026-11-29T20:00:00') });
  await page.goto(URL);

  const sess = () => page.evaluate(() => TimerApp.debug.getSession());
  const time = () => page.textContent('#timeDisplay');
  const ff = async (ms) => { await page.clock.fastForward(ms); await page.waitForTimeout(60); };

  console.log('\nDefaults');
  check('Focus defaults to 25:00', (await time()) === '25:00', await time());
  await page.click('#tab-meditation');
  check('Meditation defaults to 10:00', (await time()) === '10:00', await time());
  await page.click('#tab-winddown');
  check('Wind Down defaults to 20:00', (await time()) === '20:00', await time());
  check('Wind Down theme applied', (await page.getAttribute('body', 'data-mode')) === 'winddown');
  await page.click('#tab-focus');

  console.log('\nStart / pause / resume');
  await page.click('#startBtn');
  check('Start → running', (await sess()).status === 'running');
  check('Button shows Pause', (await page.textContent('#startLabel')) === 'Pause');
  await ff(10 * MIN);
  check('After 10 min shows 15:00', (await time()) === '15:00', await time());
  check('Tab title shows countdown', (await page.title()).startsWith('15:00'), await page.title());
  await page.click('#startBtn');
  check('Pause → paused', (await sess()).status === 'paused');
  await ff(5 * MIN);
  check('Paused time does not move', (await time()) === '15:00', await time());
  check('Button shows Resume', (await page.textContent('#startLabel')) === 'Resume');
  await page.click('#startBtn');
  check('Resume → running', (await sess()).status === 'running');
  await ff(5 * MIN);
  check('Resumed countdown continues (10:00)', (await time()) === '10:00', await time());

  console.log('\nAudio');
  check('AudioContext running after Start', (await page.evaluate(() => TimerApp.audio.contextState())) === 'running');
  check('Rain plays during focus', (await page.evaluate(() => TimerApp.audio.currentSound())) === 'rain');
  let g = await page.evaluate(() => TimerApp.audio.debugGains());
  check('Background volume applied (0.6² = .36)', Math.abs(g.bgVol - 0.36) < 0.02, g);
  await page.click('#bgMuteBtn');
  await page.waitForTimeout(400);
  g = await page.evaluate(() => TimerApp.audio.debugGains());
  check('Mute background → gain 0', g.bgVol < 0.01, g);
  check('Mute button pressed state', (await page.getAttribute('#bgMuteBtn', 'aria-pressed')) === 'true');
  await page.click('#bgMuteBtn');
  await page.fill('#bgVolume', '30');
  await page.waitForTimeout(400);
  g = await page.evaluate(() => TimerApp.audio.debugGains());
  check('Volume slider changes gain (0.3² = .09)', Math.abs(g.bgVol - 0.09) < 0.02, g);
  await page.fill('#bellVolume', '50');
  await page.waitForTimeout(400);
  g = await page.evaluate(() => TimerApp.audio.debugGains());
  check('Bell slider separate from background', Math.abs(g.bell - 0.25) < 0.02 && Math.abs(g.bgVol - 0.09) < 0.02, g);
  await page.selectOption('#soundSelect', 'brown');
  check('Changing sound while running switches live', (await page.evaluate(() => TimerApp.audio.currentSound())) === 'brown');
  check('Preview disabled while the sound is already playing', await page.isDisabled('#previewBtn'));
  // Fade check on the real audio clock
  const fadeVal = await page.evaluate(async () => {
    TimerApp.audio.scheduleFade(Date.now() + 1500, 1.5);
    const mid = await new Promise((r) => setTimeout(() => r(TimerApp.audio.debugGains().bgFade), 0));
    return mid;
  });
  await page.waitForTimeout(1900);
  const fadeEnd = await page.evaluate(() => TimerApp.audio.debugGains().bgFade);
  check('Background fades to silence at end', fadeVal > 0.5 && fadeEnd < 0.05, { fadeVal, fadeEnd });
  await page.evaluate(() => { TimerApp.audio.clearFade(); });

  console.log('\nFocus → break transitions');
  await ff(10 * MIN + 1000);
  let s = await sess();
  check('Focus completes → short break auto-starts', s.phase === 'short' && s.status === 'running', s);
  const bt = await time(); check('Break is 5 minutes', bt >= '04:50' && bt <= '05:00', bt);
  check('Background sound stops during break', (await page.evaluate(() => TimerApp.audio.currentSound())) === null);
  check('Skip break button visible', await page.isVisible('#skipBtn'));
  await ff(5 * MIN + 1000);
  s = await sess();
  check('Break ends → focus ready (not auto-started)', s.phase === 'focus' && s.status === 'idle' && s.completedFocus === 1, s);
  check('Shows "Session 2 of 4"', (await page.textContent('#statusLine')).includes('Session 2 of 4'));
  for (let i = 2; i <= 4; i++) {
    await page.click('#startBtn');
    await ff(25 * MIN + 1000);
    s = await sess();
    if (i < 4) {
      check('Focus #' + i + ' → short break', s.phase === 'short', s);
      await page.click('#skipBtn');
    }
  }
  check('After 4th focus → 15 min long break', s.phase === 'long' && s.durationMs === 15 * MIN && s.status === 'running', s);
  await ff(15 * MIN + 1000);
  s = await sess();
  check('Long break ends → cycle resets', s.phase === 'focus' && s.completedFocus === 0, s);

  console.log('\nConfirmations');
  await page.click('#startBtn');
  await ff(MIN);
  await page.click('#resetBtn');
  check('Reset while running asks to confirm', await page.isVisible('#confirmDialog'));
  await page.click('#confirmCancel'); await page.waitForSelector('#confirmDialog', { state: 'hidden' }); await page.waitForTimeout(50);
  check('Cancel keeps session running', (await sess()).status === 'running');
  await page.click('#resetBtn');
  await page.click('#confirmOk'); await page.waitForSelector('#confirmDialog', { state: 'hidden' }); await page.waitForTimeout(50);
  s = await sess();
  check('Confirm resets to 25:00 idle', s.status === 'idle' && (await time()) === '25:00', s);
  await page.click('#startBtn');
  await page.click('#tab-meditation');
  check('Switching mode while running asks to confirm', await page.isVisible('#confirmDialog'));
  await page.click('#confirmCancel'); await page.waitForSelector('#confirmDialog', { state: 'hidden' }); await page.waitForTimeout(50);
  check('Cancel stays in Focus', (await sess()).mode === 'focus');
  await page.click('#tab-meditation');
  await page.click('#confirmOk'); await page.waitForSelector('#confirmDialog', { state: 'hidden' }); await page.waitForTimeout(50);
  s = await sess();
  check('Confirm switches to Meditation (idle 10:00)', s.mode === 'meditation' && s.status === 'idle' && (await time()) === '10:00', s);
  await page.click('#tab-winddown');
  check('Switching while idle needs no confirmation', !(await page.isVisible('#confirmDialog')) && (await sess()).mode === 'winddown');

  console.log('\nRefresh recovery');
  await page.click('#tab-meditation');
  await page.click('#startBtn');
  await ff(3 * MIN);
  await page.reload();
  await page.waitForTimeout(100);
  s = await sess();
  check('Running session restored after reload', s.mode === 'meditation' && s.status === 'running', s);
  check('Restored time is correct (07:00)', (await time()) === '07:00', await time());
  await ff(2 * MIN);
  check('Countdown keeps going after reload (05:00)', (await time()) === '05:00', await time());
  await page.click('#startBtn'); // pause
  await page.reload();
  s = await sess();
  check('Paused session restored after reload', s.status === 'paused' && (await time()) === '05:00', s);
  await page.click('#startBtn'); // resume
  // Simulate the page being closed past the end time
  await page.evaluate(() => {
    const k = 'timer.v1.session';
    const v = JSON.parse(localStorage.getItem(k));
    v.endAt = Date.now() - 2 * 60000;
    localStorage.setItem(k, JSON.stringify(v));
  });
  await page.reload();
  await page.waitForTimeout(500);
  s = await sess();
  check('Session that ended while away shows complete', s.status === 'done' && (await time()) === '00:00', s);
  check('Away notice shown', (await page.textContent('#toast')).includes('finished at'), await page.textContent('#toast'));

  console.log('\nTab switching (hidden page) does not drift');
  await page.click('#tab-focus');
  await page.click('#startBtn');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await ff(7 * MIN);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(50);
  check('After 7 hidden minutes shows 18:00', (await time()) === '18:00', await time());
  // Long absence through focus + auto break
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  });
  const pageNow = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(pageNow + 18 * MIN + 5 * MIN + 30000); // timers don't fire: like a suspended tab
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(50);
  s = await sess();
  check('Absence spanning focus + break chains correctly', s.phase === 'focus' && s.status === 'idle' && s.completedFocus === 1, s);

  console.log('\nCustomize & presets');
  await page.click('#resetBtn');
  await page.click('#customizeBtn');
  check('Customize panel opens', await page.isVisible('#customizeDialog'));
  check('Focus-only settings shown', await page.isVisible('#fBreaks') && !(await page.isVisible('#fInterval')));
  await page.fill('#fMinutes', '50');
  await page.press('#fMinutes', 'Tab');
  check('Duration change applies (50:00)', (await time()) === '50:00', await time());
  await page.fill('#fMinutes', '999');
  await page.press('#fMinutes', 'Tab');
  check('Duration is clamped to 180', (await page.inputValue('#fMinutes')) === '180');
  await page.fill('#fMinutes', '50');
  await page.press('#fMinutes', 'Tab');
  await page.fill('#fPresetName', 'Deep work 50');
  await page.click('#fSavePreset');
  check('Preset listed in panel', (await page.textContent('#presetList')).includes('Deep work 50'));
  await page.fill('#fMinutes', '20');
  await page.press('#fMinutes', 'Tab');
  await page.click('button[value="done"]');
  check('Panel closes with Done', !(await page.isVisible('#customizeDialog')));
  check('Preset chip shown on main screen', await page.isVisible('.chip'));
  check('Time now 20:00', (await time()) === '20:00');
  await page.click('.chip');
  check('Applying preset restores 50:00', (await time()) === '50:00', await time());
  await page.click('#tab-meditation');
  check('Preset chips are per mode', !(await page.isVisible('#presetsBar')));
  await page.click('#customizeBtn');
  check('Meditation-only settings shown', await page.isVisible('#fInterval') && !(await page.isVisible('#fBreaks')));
  await page.selectOption('#fSound', 'tone528');
  await page.click('#fPreview');
  check('Sound preview plays', await page.evaluate(() => TimerApp.audio.isPreviewing() && TimerApp.audio.previewId() === 'tone528'));
  await page.click('#fPreview');
  check('Preview can be stopped', !(await page.evaluate(() => TimerApp.audio.isPreviewing())));
  {
    const ids = await page.evaluate(() => TimerApp.config.sounds.map((x) => x.id));
    check('New sounds are offered', ['tone963', 'white', 'pink', 'green', 'forest'].every((id) => ids.includes(id)), ids);
    const failed = await page.evaluate(async () => {
      const bad = [];
      for (const id of TimerApp.config.sounds.map((x) => x.id)) {
        if (id === 'silence') continue;
        try { TimerApp.audio.startPreview(id); if (TimerApp.audio.previewId() !== id) bad.push(id); TimerApp.audio.stopPreview(); }
        catch (e) { bad.push(id + ': ' + e.message); }
      }
      return bad;
    });
    check('Every sound starts and stops without errors', failed.length === 0, failed);
  }
  await page.keyboard.press('Escape');
  await page.click('#tab-winddown');
  await page.click('#customizeBtn');
  check('Wind Down-only settings shown', await page.isVisible('#fWindFade'));
  await page.keyboard.press('Escape');
  await page.reload();
  let prefs = await page.evaluate(() => TimerApp.debug.getPrefs());
  check('Preferences persist after reload', prefs.modes.focus.minutes === 50 && prefs.modes.meditation.sound === 'tone528' && prefs.mode === 'winddown', prefs);
  check('Presets persist after reload', (await page.evaluate(() => TimerApp.debug.getPresets())).length === 1);

  console.log('\nKeyboard');
  await page.locator('body').click({ position: { x: 5, y: 600 } });
  await page.keyboard.press('1');
  check('Key 1 → Focus', (await sess()).mode === 'focus');
  await page.keyboard.press('Space');
  check('Space starts', (await sess()).status === 'running');
  await page.keyboard.press('Space');
  check('Space pauses', (await sess()).status === 'paused');
  await page.keyboard.press('m');
  prefs = await page.evaluate(() => TimerApp.debug.getPrefs());
  check('M mutes all', prefs.global.bgMuted && prefs.global.bellMuted);
  await page.keyboard.press('m');
  await page.keyboard.press('r');
  check('R asks to confirm reset of active session', await page.isVisible('#confirmDialog'));
  await page.keyboard.press('Enter'); // focus is on "Keep going"
  await page.waitForTimeout(100);
  check('Enter on default button keeps session', (await sess()).status === 'paused');
  await page.focus('#tab-focus');
  await page.keyboard.press('ArrowRight');
  check('Arrow keys move between tabs', await page.evaluate(() => document.activeElement.id) === 'tab-meditation');
  await page.click('#resetBtn');
  await page.click('#confirmOk'); await page.waitForSelector('#confirmDialog', { state: 'hidden' }); await page.waitForTimeout(50);

  console.log('\nLayout');
  for (const vp of [[390, 844], [375, 667], [360, 740], [430, 932], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width: vp[0], height: vp[1] });
    await page.waitForTimeout(100);
    const m = await page.evaluate(() => {
      const r = (id) => document.getElementById(id).getBoundingClientRect();
      return {
        start: r('startBtn').bottom, sound: r('soundSelect').bottom, bell: r('bellVolume').bottom,
        cust: r('customizeBtn').bottom, overflowX: document.documentElement.scrollWidth > innerWidth
      };
    });
    const visible = m.start <= vp[1] && m.bell <= vp[1];
    check(vp.join('×') + ': Start + sound controls visible without scrolling, no sideways scroll', visible && !m.overflowX, m);
    if (vp[1] >= 740) check(vp.join('×') + ': Customize visible too', m.cust <= vp[1], m);
  }

  console.log('\nReduced motion & accessibility');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.click('#startBtn');
  await ff(MIN);
  check('Timer works with reduced motion', (await time()) === '49:00', await time());
  await page.click('#startBtn');
  await page.addScriptTag({ path: require.resolve('axe-core') });
  for (const mode of ['focus', 'meditation', 'winddown']) {
    await page.click('#tab-' + mode);
    if (await page.isVisible('#confirmDialog')) await page.click('#confirmOk'); await page.waitForSelector('#confirmDialog', { state: 'hidden' }); await page.waitForTimeout(50);
    await page.waitForTimeout(1100);
    const res = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }));
    const v = res.violations.map((x) => x.id + ' (' + x.nodes.length + '): ' + x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', '));
    check('axe WCAG A/AA — ' + mode, v.length === 0, v);
  }

  console.log('\nPrivacy page & network');
  await page.goto(URL + 'privacy.html');
  check('Privacy page loads', (await page.textContent('h1')) === 'Privacy');
  check('Privacy page shows the MomentLogix name', (await page.textContent('.brand-name')) === 'MomentLogix' && (await page.title()).includes('MomentLogix'));
  check('Privacy page has its canonical link', await page.evaluate(() => document.querySelector('link[rel=canonical]')?.href) === 'https://momentlogix.com/privacy.html');
  check('Privacy page lists the contact email', (await page.textContent('main')).includes('info@CapriceLogix.com') && (await page.textContent("main")).includes("Caprice Logix"));

  console.log('\nGuides, contact & SEO files');
  const guides = ['pomodoro-technique.html', 'meditation-for-beginners.html', 'evening-wind-down-routine.html', 'noise-colors-explained.html',
    'focus-methods-compared.html', 'study-with-a-timer.html', 'work-from-home-focus.html', 'desk-breathing-break.html'];
  const infoPages = ['guides.html', 'about.html', 'how-it-works.html', 'faq.html'];
  for (const g of guides) {
    await page.goto(URL + g);
    const info = await page.evaluate(() => ({ h1: document.querySelector('h1')?.textContent || '', words: document.querySelector('article').innerText.split(/\s+/).length, canon: document.querySelector('link[rel=canonical]')?.href, title: document.title, overflow: document.documentElement.scrollWidth > innerWidth }));
    check(g + ': loads with a heading, 500+ words, canonical link', info.h1.length > 10 && info.words >= 500 && info.canon === 'https://momentlogix.com/' + g && info.title.includes('MomentLogix'), info);
    await page.addScriptTag({ path: require.resolve('axe-core') });
    const res = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }));
    check(g + ': axe WCAG A/AA', res.violations.length === 0, res.violations.map((x) => x.id + ': ' + x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')));
  }
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(URL + guides[0]);
  check('Guide page has no sideways scroll at 320px', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('a.cta');
  await page.waitForLoadState();
  check('Guide button opens the timer in its mode', await page.evaluate(() => document.body.dataset.mode) === 'focus');
  await page.goto(URL + '?mode=meditation');
  check('?mode=meditation opens Meditation', await page.evaluate(() => document.body.dataset.mode) === 'meditation' && (await page.textContent('#timeDisplay')).startsWith('10:00'));
  const home = await page.evaluate(() => ({ guides: [...document.querySelectorAll('#guides a')].map((a) => a.getAttribute('href')), contact: document.querySelector('#contact a[href^=mailto]')?.getAttribute('href') }));
  check('About and footer say MomentLogix is run by Caprice Logix', await page.evaluate(() => document.querySelector('#about').textContent.includes('Caprice Logix') && document.querySelector('.site-footer').textContent.includes('Caprice Logix')));
  check('Home page declares https://momentlogix.com/ as canonical, also when opened with ?mode=', await page.evaluate(() => document.querySelector('link[rel=canonical]')?.href) === 'https://momentlogix.com/');
  check('Main page shows the newest guides, links the hub, About, FAQ and the contact email', home.guides.length >= 4 && home.guides.includes('guides.html') && home.contact === 'mailto:info@CapriceLogix.com' && await page.evaluate(() => ['about.html', 'faq.html', 'how-it-works.html'].every((h) => document.querySelector('.site-footer a[href="' + h + '"]'))), home);
  for (const ip of infoPages) {
    await page.goto(URL + ip);
    const info = await page.evaluate(() => ({ h1: document.querySelector('h1')?.textContent || '', words: document.querySelector('article').innerText.split(/\s+/).length, canon: document.querySelector('link[rel=canonical]')?.href, ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((x) => { try { return JSON.parse(x.textContent)['@type']; } catch (e) { return 'INVALID'; } }) }));
    check(ip + ': loads with a heading, real content, canonical link, valid structured data', info.h1.length > 3 && info.words >= 250 && info.canon === 'https://momentlogix.com/' + ip && !info.ld.includes('INVALID'), info);
    await page.addScriptTag({ path: require.resolve('axe-core') });
    const res = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }));
    check(ip + ': axe WCAG A/AA', res.violations.length === 0, res.violations.map((x) => x.id + ': ' + x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')));
  }
  await page.goto(URL + 'guides.html');
  const hub = await page.evaluate(() => [...document.querySelectorAll('article a')].map((a) => a.getAttribute('href')));
  check('Guides hub links every guide', guides.every((g) => hub.includes(g)), hub);
  await page.goto(URL + 'about.html');
  check('About page names Caprice Logix, says "we", and has the contact email', await page.evaluate(() => { const t = document.querySelector('article').textContent; return t.includes('Caprice Logix') && /\bWe\b/.test(t) && !!document.querySelector('#contact ~ p a[href="mailto:info@CapriceLogix.com"]'); }));
  await page.goto(URL + guides[5]);
  check('Guide pages show a byline with dates and Article structured data', await page.evaluate(() => /By the MomentLogix team · Published/.test(document.querySelector('.byline')?.textContent || '') && JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@type'] === 'Article'));
  const sitemap = await (await page.request.get(URL + 'sitemap.xml')).text();
  check('sitemap.xml lists the home page, every guide and info page', sitemap.includes('<loc>https://momentlogix.com/</loc>') && [...guides, ...infoPages].every((g) => sitemap.includes('/' + g + '</loc>')));
  const robots = await (await page.request.get(URL + 'robots.txt')).text();
  check('robots.txt allows crawling and points to the sitemap', /Allow: \//.test(robots) && robots.includes('Sitemap: https://momentlogix.com/sitemap.xml'));
  check('No third-party requests other than the AdSense script', external.length === 0, external);
  check('AdSense script requested with the MomentLogix publisher ID', adRequests.length > 0 && adRequests.every((u) => u.includes('client=ca-pub-9316402811220333')), adRequests.slice(0, 3));
  for (const pg of ['', 'privacy.html', ...guides, ...infoPages]) {
    const html = await (await page.request.get(URL + pg)).text();
    const n = (html.match(/adsbygoogle\.js\?client=ca-pub-9316402811220333/g) || []).length;
    check((pg || 'index.html') + ': AdSense code in <head> exactly once', n === 1 && html.indexOf('adsbygoogle.js') < html.indexOf('</head>'));
  }
  const adsTxt = await (await page.request.get(URL + 'ads.txt')).text();
  check('ads.txt authorizes Google for this publisher', adsTxt.trim() === 'google.com, pub-9316402811220333, DIRECT, f08c47fec0942fa0');
  await page.goto(URL + 'privacy.html');
  const priv = await page.textContent('main');
  check('Privacy page discloses AdSense, cookies and opt-out choices', ['Google AdSense', 'cookies', 'My Ad Center', 'consent'].every((w) => priv.includes(w)) && !priv.includes('no advertising'));
  check('No console/page errors', errors.length === 0, errors);

  await browser.close();
  server.close();
  console.log('\n' + passed + ' passed, ' + failures.length + ' failed');
  process.exit(failures.length ? 1 : 0);
})().catch((e) => { console.error(e); server.close(); process.exit(1); });

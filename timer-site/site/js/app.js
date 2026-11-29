/*
 * App controller: wires the timer engine, audio engine, storage and DOM.
 */
(function () {
  const { config, storage, timer, audio } = TimerApp;
  const $ = (id) => document.getElementById(id);
  const MODES = Object.keys(config.modes);
  const C = 2 * Math.PI * 100; // ring circumference (r = 100)
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- state ----------
  let prefs = loadPrefs();
  let presets = loadPresets();
  let session = loadSession();
  let rafId = null;
  let rafIsTimeout = false;
  let endTimer = null;
  let wakeLock = null;
  let audioArmed = false; // true once the user has interacted this page load
  let lastMinuteLabel = '';
  // End times that had a bell scheduled on a running audio clock.
  const scheduledEnds = new Set();

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function loadPrefs() {
    const saved = storage.load('prefs', null) || {};
    const p = { mode: 'focus', modes: {}, global: Object.assign({}, config.globalDefaults, saved.global || {}), activePreset: saved.activePreset || {} };
    MODES.forEach((m) => {
      p.modes[m] = Object.assign({}, config.modes[m].defaults, (saved.modes && saved.modes[m]) || {});
    });
    if (MODES.indexOf(saved.mode) >= 0) p.mode = saved.mode;
    return p;
  }
  function savePrefs() { storage.save('prefs', prefs); }

  function loadPresets() {
    const list = storage.load('presets', []);
    return Array.isArray(list) ? list.filter((x) => x && x.id && MODES.indexOf(x.mode) >= 0) : [];
  }
  function savePresets() { storage.save('presets', presets); }

  function loadSession() {
    const s = storage.load('session', null);
    if (s && MODES.indexOf(s.mode) >= 0 && typeof s.durationMs === 'number' && s.status) {
      if (s.status === 'running' && typeof s.endAt !== 'number') s.status = 'idle';
      return s;
    }
    return null;
  }
  function saveSession() { storage.save('session', session); }

  function settings(mode) { return prefs.modes[mode || prefs.mode]; }

  // ---------- helpers ----------
  function clockTime(ms) {
    return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  let toastTimer = null;
  function toast(msg, ms) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms || 3600);
  }

  function confirmAction(title, text, okLabel) {
    const dlg = $('confirmDialog');
    $('confirmTitle').textContent = title;
    $('confirmText').textContent = text;
    $('confirmOk').textContent = okLabel || 'Continue';
    return new Promise((resolve) => {
      if (typeof dlg.showModal !== 'function') {
        resolve(window.confirm(title + '\n\n' + text));
        return;
      }
      dlg.returnValue = '';
      const onClose = () => {
        dlg.removeEventListener('close', onClose);
        resolve(dlg.returnValue === 'ok');
      };
      dlg.addEventListener('close', onClose);
      dlg.showModal();
      $('confirmCancel').focus();
    });
  }

  function clampNum(v, min, max, fallback) {
    const n = Math.round(Number(v));
    if (!isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  // ---------- audio sync ----------
  function soundPhase(s) {
    return s.phase === 'focus' || s.phase === 'main';
  }

  function fadeSecondsFor(s) {
    const st = settings(s.mode);
    let f = Number(st.fadeSeconds) || 8;
    if (s.mode === 'winddown' && st.windDownFadeMinutes > 0) f = Math.max(f, st.windDownFadeMinutes * 60);
    return f;
  }

  // Bring audio in line with the session. Safe to call any time.
  function syncAudio() {
    if (!audioArmed) return;
    const st = settings(session.mode);
    audio.setVolume(prefs.global.bgMuted ? 0 : st.soundVolume);
    audio.setBellVolume(prefs.global.bellMuted ? 0 : st.bellVolume);
    audio.cancelScheduledBells();
    if (session.status !== 'running') {
      audio.stopBackground(0.6);
      audio.clearFade();
      return;
    }
    if (soundPhase(session) && st.sound !== 'silence') {
      audio.startBackground(st.sound);
      audio.scheduleFade(session.endAt, fadeSecondsFor(session));
    } else {
      audio.stopBackground(1.2);
    }
    // End bell on the audio clock — keeps ringing on time even when the tab
    // is in the background and timers are throttled.
    audio.playBell(st.bell, { atWallMs: session.endAt, strikes: session.mode === 'focus' ? 1 : 2 });
    // Meditation interval bells
    if (session.mode === 'meditation' && Number(st.intervalBellMinutes) > 0) {
      const every = Number(st.intervalBellMinutes) * 60000;
      const startedAt = session.endAt - session.durationMs;
      const now = Date.now();
      for (let t = startedAt + every; t < session.endAt - 1000; t += every) {
        if (t > now) audio.playBell(st.bell, { atWallMs: t, level: 0.55 });
      }
    }
    if (audio.isReady()) scheduledEnds.add(session.endAt);
  }

  function armAudio() {
    audioArmed = true;
    return audio.unlock();
  }

  // ---------- rendering ----------
  function render() {
    const now = Date.now();
    const rem = timer.remaining(session, now);
    const frac = session.durationMs > 0 ? Math.max(0, Math.min(1, rem / session.durationMs)) : 0;
    const text = timer.format(rem);
    const timeEl = $('timeDisplay');
    if (timeEl.textContent !== text) timeEl.textContent = text;
    timeEl.classList.toggle('long', text.length > 5);

    // Ring
    const prog = $('ringProgress');
    if (frac <= 0.0005) {
      prog.style.opacity = '0';
    } else {
      prog.style.opacity = '1';
      prog.setAttribute('stroke-dasharray', (C * frac).toFixed(2) + ' ' + C.toFixed(2));
      prog.setAttribute('stroke-dashoffset', (-C * (1 - frac)).toFixed(2));
    }
    const a = (1 - frac) * 2 * Math.PI;
    const knob = $('ringKnob');
    knob.setAttribute('cx', (110 + 100 * Math.sin(a)).toFixed(2));
    knob.setAttribute('cy', (110 - 100 * Math.cos(a)).toFixed(2));

    // Accessible time label — update about once a minute
    const mins = Math.ceil(rem / 60000);
    const label = mins <= 1 && rem > 0 ? 'Less than a minute remaining' : mins + ' minutes remaining';
    if (label !== lastMinuteLabel) {
      timeEl.setAttribute('aria-label', label);
      lastMinuteLabel = label;
    }

    if (session.status === 'running') {
      document.title = text + ' · ' + timer.phaseLabel(session) + ' — ' + config.APP_NAME;
    } else if (session.status === 'paused') {
      document.title = '⏸ ' + text + ' · ' + timer.phaseLabel(session) + ' — ' + config.APP_NAME;
    } else {
      document.title = config.APP_NAME + ' — Focus, Meditation & Wind Down';
    }
  }

  function renderStatic() {
    const mode = session.mode;
    const st = settings(mode);
    document.body.dataset.mode = mode;
    document.body.classList.toggle('is-running', session.status === 'running');
    document.body.classList.toggle('is-paused', session.status === 'paused');
    document.querySelector('meta[name="theme-color"]').setAttribute('content',
      mode === 'focus' ? '#0a1830' : mode === 'meditation' ? '#3a1c4c' : '#0d2219');

    // Tabs
    document.querySelectorAll('.tab').forEach((t) => {
      const sel = t.dataset.mode === mode;
      t.setAttribute('aria-selected', sel ? 'true' : 'false');
      t.tabIndex = sel ? 0 : -1;
    });
    $('timer-panel').setAttribute('aria-labelledby', 'tab-' + mode);

    // Labels
    const pl = timer.phaseLabel(session);
    $('phaseTop').textContent = pl;
    $('phaseBottom').textContent = pl;

    // Start button
    const isBreak = session.phase === 'short' || session.phase === 'long';
    let startText = 'Start';
    if (session.status === 'running') startText = 'Pause';
    else if (session.status === 'paused') startText = 'Resume';
    else if (session.status === 'done') startText = 'Start again';
    else if (isBreak) startText = 'Start break';
    $('startLabel').textContent = startText;
    $('startBtn').setAttribute('aria-label', startText + ' ' + pl.toLowerCase() + ' timer');

    // Cycle dots (Focus)
    const dots = $('cycleDots');
    dots.innerHTML = '';
    if (mode === 'focus' && st.breaks !== 'off') {
      for (let i = 0; i < st.longBreakEvery; i++) {
        const d = document.createElement('span');
        d.className = 'dot' + (i < session.completedFocus ? ' done' : '');
        dots.appendChild(d);
      }
    }

    // Status line
    $('statusLine').textContent = statusText();
    $('skipBtn').hidden = !(mode === 'focus' && isBreak);

    // Sound card
    $('soundSelect').value = st.sound;
    setRange($('bgVolume'), st.soundVolume);
    setRange($('bellVolume'), st.bellVolume);
    setPressed($('bgMuteBtn'), prefs.global.bgMuted, 'background sound');
    setPressed($('bellMuteBtn'), prefs.global.bellMuted, 'ending bell');
    $('bellLabel').textContent = mode === 'focus' ? 'Ending bell' : 'Ending bell';
    updatePreviewBtn();
    renderPresetChips();
    render();
  }

  function statusText() {
    const st = settings(session.mode);
    const isBreak = session.phase === 'short' || session.phase === 'long';
    if (session.status === 'running') {
      if (isBreak) return 'Break · back to focus at ' + clockTime(session.endAt);
      return 'Ends at ' + clockTime(session.endAt);
    }
    if (session.status === 'paused') return 'Paused';
    if (session.status === 'done') return 'Session complete';
    if (session.mode === 'focus') {
      if (isBreak) return (session.phase === 'long' ? 'Long' : 'Short') + ' break ready';
      if (st.breaks === 'off') return 'Breaks off';
      const n = (session.completedFocus % st.longBreakEvery) + 1;
      return 'Session ' + n + ' of ' + st.longBreakEvery;
    }
    return '';
  }

  function setRange(el, v) {
    const pct = Math.round(v * 100);
    if (Number(el.value) !== pct) el.value = pct;
    el.style.setProperty('--pct', pct + '%');
  }

  function setPressed(btn, on, what) {
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', (on ? 'Unmute ' : 'Mute ') + what);
  }

  // ---------- loop ----------
  function loop() {
    rafId = null;
    check();
    render();
    if (session.status === 'running' && !document.hidden) {
      rafIsTimeout = !!(reduceMotion && reduceMotion.matches);
      rafId = rafIsTimeout ? setTimeout(loop, 250) : requestAnimationFrame(loop);
    }
  }

  function kick() {
    if (rafId != null) {
      if (rafIsTimeout) clearTimeout(rafId);
      else cancelAnimationFrame(rafId);
      rafId = null;
    }
    clearTimeout(endTimer);
    if (session.status === 'running') {
      endTimer = setTimeout(() => { check(); render(); }, Math.max(0, session.endAt - Date.now()) + 30);
      loop();
    } else {
      render();
    }
  }

  // Fallback heartbeat (works when rAF is paused in background tabs).
  setInterval(() => { if (session.status === 'running') { check(); render(); } }, 1000);

  // ---------- transitions ----------
  function check() {
    if (session.status !== 'running') return;
    const now = Date.now();
    if (now < session.endAt) return;
    const res = timer.advance(session, settings(session.mode), now);
    session = res.session;
    saveSession();
    const last = res.events[res.events.length - 1];
    if (last) onCompleted(res.events, now);
    renderStatic();
    syncAudio();
    updateWakeLock();
    kick();
  }

  function onCompleted(events, now) {
    const last = events[events.length - 1];
    const lateMs = now - last.at;
    const st = settings(last.mode);
    // The bell was scheduled on the audio clock. If the audio context was
    // asleep (device sleep, phone lock), the scheduled bell may never have
    // sounded — ring now if we're only a little late.
    if (audioArmed && lateMs < 60000 && !audioBellLikelyPlayed(last.at)) {
      audio.playBell(st.bell, { strikes: last.mode === 'focus' ? 1 : 2 });
    }
    let msg;
    if (last.mode === 'focus') {
      if (last.phase === 'focus') {
        msg = session.status === 'running'
          ? 'Focus session complete — ' + (session.phase === 'long' ? 'long' : 'short') + ' break started.'
          : 'Focus session complete.' + (session.phase === 'short' || session.phase === 'long' ? ' Press Start for your break.' : '');
      } else {
        msg = session.status === 'running' ? 'Break over — focus session started.' : 'Break over. Press Start when you’re ready to focus.';
      }
    } else {
      msg = (last.mode === 'meditation' ? 'Meditation' : 'Wind Down') + ' complete.';
    }
    if (lateMs > 60000) msg += ' (Finished at ' + clockTime(last.at) + ' while you were away.)';
    toast(msg, 5000);
  }

  function audioBellLikelyPlayed(at) {
    return scheduledEnds.has(at) && audio.isReady();
  }

  // ---------- actions ----------
  function startPause() {
    const now = Date.now();
    const wasIdle = session.status === 'idle' || session.status === 'done';
    if (session.status === 'running') {
      session = timer.pause(session, now);
      toast('Paused');
    } else {
      if (session.status === 'done') session = timer.reset(session, settings(session.mode));
      session = timer.start(session, now);
    }
    saveSession();
    const p = armAudio();
    renderStatic();
    p.then(() => {
      syncAudio();
      const st = settings(session.mode);
      if (wasIdle && session.status === 'running' && session.mode === 'meditation' && st.startBell) {
        audio.playBell(st.bell, { level: 0.6 });
      }
    });
    updateWakeLock();
    kick();
  }

  async function resetTimer() {
    if (timer.isActive(session)) {
      const ok = await confirmAction('Reset the timer?', 'This ends the current ' + timer.phaseLabel(session).toLowerCase() + ' session and puts the timer back to the start.', 'Reset');
      if (!ok) return;
      session = timer.reset(session, settings(session.mode));
    } else if (session.mode === 'focus' && (session.phase !== 'focus' || session.completedFocus > 0)) {
      // Idle reset in Focus also restarts the four-session cycle.
      session = timer.create('focus', settings('focus'), 0);
    } else {
      session = timer.reset(session, settings(session.mode));
    }
    saveSession();
    renderStatic();
    syncAudio();
    updateWakeLock();
    kick();
    toast('Timer reset');
  }

  async function switchMode(mode) {
    if (mode === session.mode) return;
    if (timer.isActive(session)) {
      const ok = await confirmAction(
        'Switch to ' + config.modes[mode].label + '?',
        'This ends your current ' + timer.phaseLabel(session).toLowerCase() + ' session.',
        'Switch'
      );
      if (!ok) {
        const t = document.querySelector('.tab[data-mode="' + session.mode + '"]');
        if (t) t.focus();
        return;
      }
    }
    audio.stopPreview();
    prefs.mode = mode;
    savePrefs();
    session = timer.create(mode, settings(mode), 0);
    saveSession();
    renderStatic();
    syncAudio();
    updateWakeLock();
    kick();
    if ($('customizeDialog').open) fillCustomize();
  }

  function skipBreak() {
    session = timer.skip(session, settings('focus'), Date.now());
    saveSession();
    renderStatic();
    syncAudio();
    updateWakeLock();
    kick();
    toast('Break skipped');
  }

  // ---------- settings changes ----------
  function changeSetting(name, value, opts) {
    const mode = session.mode;
    prefs.modes[mode][name] = value;
    if (!(opts && opts.keepPreset)) delete prefs.activePreset[mode];
    savePrefs();
    const durationKeys = ['minutes', 'shortBreakMinutes', 'longBreakMinutes', 'longBreakEvery', 'breaks'];
    if (durationKeys.indexOf(name) >= 0 && !timer.isActive(session)) {
      if (name === 'longBreakEvery' || name === 'breaks') session.completedFocus = Math.min(session.completedFocus, (prefs.modes[mode].longBreakEvery || 4) - 1);
      if (name === 'breaks' && value === 'off' && session.phase !== 'focus') session = timer.create('focus', settings('focus'), 0);
      session = timer.applySettings(session, settings(mode));
      saveSession();
    }
    if (name === 'soundVolume') audio.setVolume(prefs.global.bgMuted ? 0 : value);
    else if (name === 'bellVolume') audio.setBellVolume(prefs.global.bellMuted ? 0 : value);
    else syncAudio();
    renderStatic();
    kick();
  }

  // ---------- presets ----------
  function renderPresetChips() {
    const mine = presets.filter((p) => p.mode === session.mode);
    $('presetsBar').hidden = mine.length === 0;
    const wrap = $('presetChips');
    wrap.innerHTML = '';
    mine.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = p.name;
      b.setAttribute('aria-pressed', prefs.activePreset[session.mode] === p.id ? 'true' : 'false');
      b.title = p.settings.minutes + ' min · ' + soundLabel(p.settings.sound);
      b.addEventListener('click', () => applyPreset(p.id));
      wrap.appendChild(b);
    });
  }

  function soundLabel(id) {
    const s = config.sounds.find((x) => x.id === id);
    return s ? s.label : id;
  }

  async function applyPreset(id) {
    const p = presets.find((x) => x.id === id);
    if (!p) return;
    if (timer.isActive(session)) {
      const ok = await confirmAction('Apply “' + p.name + '”?', 'This resets the current session with the preset’s settings.', 'Apply');
      if (!ok) return;
    }
    prefs.modes[p.mode] = Object.assign({}, config.modes[p.mode].defaults, clone(p.settings));
    prefs.activePreset[p.mode] = p.id;
    savePrefs();
    session = timer.create(p.mode, settings(p.mode), p.mode === 'focus' && session.mode === 'focus' ? session.completedFocus : 0);
    saveSession();
    renderStatic();
    syncAudio();
    updateWakeLock();
    kick();
    if ($('customizeDialog').open) fillCustomize();
    toast('Preset “' + p.name + '” applied');
  }

  function savePreset() {
    const input = $('fPresetName');
    const name = input.value.trim().slice(0, 32);
    if (!name) {
      input.focus();
      toast('Give your preset a name first');
      return;
    }
    const mode = session.mode;
    const existing = presets.find((p) => p.mode === mode && p.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      existing.settings = clone(settings(mode));
      prefs.activePreset[mode] = existing.id;
    } else {
      const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      presets.push({ id, name, mode, settings: clone(settings(mode)), createdAt: Date.now() });
      prefs.activePreset[mode] = id;
    }
    savePresets();
    savePrefs();
    input.value = '';
    renderPresetList();
    renderPresetChips();
    toast(existing ? 'Preset updated on this device' : 'Preset saved on this device');
  }

  function deletePreset(id) {
    const p = presets.find((x) => x.id === id);
    presets = presets.filter((x) => x.id !== id);
    MODES.forEach((m) => { if (prefs.activePreset[m] === id) delete prefs.activePreset[m]; });
    savePresets();
    savePrefs();
    renderPresetList();
    renderPresetChips();
    if (p) toast('Deleted “' + p.name + '”');
  }

  function renderPresetList() {
    const list = $('presetList');
    list.innerHTML = '';
    const mine = presets.filter((p) => p.mode === session.mode);
    if (!mine.length) {
      const li = document.createElement('li');
      li.className = 'preset-empty';
      li.style.background = 'none';
      li.textContent = 'No presets for ' + config.modes[session.mode].label + ' yet.';
      list.appendChild(li);
      return;
    }
    mine.forEach((p) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.className = 'pname';
      name.textContent = p.name;
      const meta = document.createElement('span');
      meta.className = 'pmeta';
      meta.textContent = p.settings.minutes + ' min · ' + soundLabel(p.settings.sound);
      const apply = document.createElement('button');
      apply.type = 'button';
      apply.className = 'mini-btn';
      apply.textContent = 'Apply';
      apply.setAttribute('aria-label', 'Apply preset ' + p.name);
      apply.addEventListener('click', () => applyPreset(p.id));
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'mini-btn';
      del.textContent = 'Delete';
      del.setAttribute('aria-label', 'Delete preset ' + p.name);
      del.addEventListener('click', () => deletePreset(p.id));
      li.append(name, meta, apply, del);
      list.appendChild(li);
    });
  }

  // ---------- customize dialog ----------
  function fillCustomize() {
    const mode = session.mode;
    const st = settings(mode);
    $('customizeTitle').textContent = 'Customize ' + config.modes[mode].label;
    $('fMinutesLabel').textContent = mode === 'focus' ? 'Focus length (minutes)' : 'Session length (minutes)';
    document.querySelectorAll('.mode-only').forEach((el) => { el.hidden = el.dataset.for !== mode; });
    $('activeNote').hidden = !timer.isActive(session);
    $('fMinutes').value = st.minutes;
    $('fSound').value = st.sound;
    setRange($('fSoundVol'), st.soundVolume);
    setRange($('fBellVol'), st.bellVolume);
    $('fFade').value = String(st.fadeSeconds);
    $('fBell').value = st.bell;
    $('fAwake').checked = !!prefs.global.keepAwake;
    if (mode === 'focus') {
      $('fBreaks').value = st.breaks;
      $('fShort').value = st.shortBreakMinutes;
      $('fLong').value = st.longBreakMinutes;
      $('fEvery').value = st.longBreakEvery;
      $('fAutoFocus').checked = !!st.autoStartFocus;
      const breakOff = st.breaks === 'off';
      ['fShort', 'fLong', 'fEvery', 'fAutoFocus'].forEach((id) => { $(id).disabled = breakOff; });
    } else if (mode === 'meditation') {
      $('fInterval').value = String(st.intervalBellMinutes);
      $('fStartBell').checked = !!st.startBell;
    } else {
      $('fWindFade').value = String(st.windDownFadeMinutes);
    }
    renderPresetList();
    updatePreviewBtn();
  }

  function openCustomize() {
    fillCustomize();
    const dlg = $('customizeDialog');
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
  }

  // ---------- preview ----------
  function updatePreviewBtn() {
    const st = settings(session.mode);
    const playingLive = session.status === 'running' && soundPhase(session) && audioArmed;
    const prev = audio.isPreviewing();
    [$('previewBtn'), $('fPreview')].forEach((b) => {
      b.textContent = prev ? 'Stop' : 'Preview';
      b.setAttribute('aria-pressed', prev ? 'true' : 'false');
      b.disabled = st.sound === 'silence' || playingLive;
      b.title = playingLive ? 'This sound is already playing' : st.sound === 'silence' ? 'Silence has nothing to preview' : '';
      b.setAttribute('aria-label', prev ? 'Stop preview' : 'Preview ' + soundLabel(st.sound));
    });
  }

  function togglePreview() {
    if (audio.isPreviewing()) {
      audio.stopPreview();
      updatePreviewBtn();
      return;
    }
    const st = settings(session.mode);
    if (st.sound === 'silence') return;
    armAudio().then(() => {
      audio.setVolume(prefs.global.bgMuted ? 0 : st.soundVolume);
      audio.startPreview(st.sound, 6, updatePreviewBtn);
      updatePreviewBtn();
      if (prefs.global.bgMuted) toast('Background sound is muted — unmute to hear the preview');
    });
  }

  function testBell() {
    const st = settings(session.mode);
    armAudio().then(() => {
      audio.setBellVolume(prefs.global.bellMuted ? 0 : st.bellVolume);
      audio.playBell(st.bell);
      if (prefs.global.bellMuted) toast('The bell is muted — unmute to hear it');
    });
  }

  // ---------- mute ----------
  function setMute(which, on) {
    prefs.global[which] = on;
    savePrefs();
    const st = settings(session.mode);
    if (which === 'bgMuted') audio.setVolume(on ? 0 : st.soundVolume);
    else audio.setBellVolume(on ? 0 : st.bellVolume);
    renderStatic();
  }

  function toggleAllMute() {
    const anyOn = !prefs.global.bgMuted || !prefs.global.bellMuted;
    setMute('bgMuted', anyOn);
    setMute('bellMuted', anyOn);
    toast(anyOn ? 'All sound muted' : 'Sound unmuted');
  }

  // ---------- wake lock ----------
  async function updateWakeLock() {
    const want = prefs.global.keepAwake && session.status === 'running' && !document.hidden;
    try {
      if (want && !wakeLock && 'wakeLock' in navigator) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      } else if (!want && wakeLock) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch (e) {
      wakeLock = null;
    }
  }

  // ---------- wiring ----------
  function populateSelect(sel, items) {
    sel.innerHTML = '';
    items.forEach((it) => {
      const o = document.createElement('option');
      o.value = it.id;
      o.textContent = it.label;
      sel.appendChild(o);
    });
  }

  function wire() {
    populateSelect($('soundSelect'), config.sounds);
    populateSelect($('fSound'), config.sounds);
    populateSelect($('fBell'), config.bells);

    // Tabs (manual activation: arrows move focus, Enter/Space/click activates)
    const tabs = Array.from(document.querySelectorAll('.tab'));
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => switchMode(t.dataset.mode));
      t.addEventListener('keydown', (e) => {
        let j = null;
        if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = tabs.length - 1;
        if (j != null) { e.preventDefault(); tabs[j].focus(); }
      });
    });

    $('startBtn').addEventListener('click', startPause);
    $('resetBtn').addEventListener('click', resetTimer);
    $('skipBtn').addEventListener('click', skipBreak);
    $('customizeBtn').addEventListener('click', openCustomize);
    $('previewBtn').addEventListener('click', togglePreview);
    $('fPreview').addEventListener('click', togglePreview);
    $('testBellBtn').addEventListener('click', testBell);
    $('fTestBell').addEventListener('click', testBell);
    $('bgMuteBtn').addEventListener('click', () => { armAudio(); setMute('bgMuted', !prefs.global.bgMuted); });
    $('bellMuteBtn').addEventListener('click', () => { armAudio(); setMute('bellMuted', !prefs.global.bellMuted); });

    $('soundSelect').addEventListener('change', (e) => {
      audio.stopPreview();
      changeSetting('sound', e.target.value);
    });
    $('bgVolume').addEventListener('input', (e) => changeSetting('soundVolume', e.target.value / 100, { keepPreset: true }));
    $('bellVolume').addEventListener('input', (e) => changeSetting('bellVolume', e.target.value / 100, { keepPreset: true }));

    // Customize form fields
    const lim = config.limits;
    const numField = (id, key, range) => {
      $(id).addEventListener('change', (e) => {
        const v = clampNum(e.target.value, range[0], range[1], settings()[key]);
        e.target.value = v;
        changeSetting(key, v);
      });
    };
    numField('fMinutes', 'minutes', lim.minutes);
    numField('fShort', 'shortBreakMinutes', lim.breakMinutes);
    numField('fLong', 'longBreakMinutes', lim.breakMinutes);
    numField('fEvery', 'longBreakEvery', lim.longBreakEvery);
    $('fBreaks').addEventListener('change', (e) => { changeSetting('breaks', e.target.value); fillCustomize(); });
    $('fAutoFocus').addEventListener('change', (e) => changeSetting('autoStartFocus', e.target.checked));
    $('fInterval').addEventListener('change', (e) => changeSetting('intervalBellMinutes', Number(e.target.value)));
    $('fStartBell').addEventListener('change', (e) => changeSetting('startBell', e.target.checked));
    $('fWindFade').addEventListener('change', (e) => changeSetting('windDownFadeMinutes', Number(e.target.value)));
    $('fSound').addEventListener('change', (e) => { audio.stopPreview(); changeSetting('sound', e.target.value); });
    $('fSoundVol').addEventListener('input', (e) => { setRange(e.target, e.target.value / 100); changeSetting('soundVolume', e.target.value / 100, { keepPreset: true }); });
    $('fBellVol').addEventListener('input', (e) => { setRange(e.target, e.target.value / 100); changeSetting('bellVolume', e.target.value / 100, { keepPreset: true }); });
    $('fFade').addEventListener('change', (e) => changeSetting('fadeSeconds', Number(e.target.value)));
    $('fBell').addEventListener('change', (e) => changeSetting('bell', e.target.value));
    $('fAwake').addEventListener('change', (e) => {
      prefs.global.keepAwake = e.target.checked;
      savePrefs();
      updateWakeLock();
      if (e.target.checked && !('wakeLock' in navigator)) toast('This browser doesn’t support keeping the screen awake');
    });
    $('fSavePreset').addEventListener('click', savePreset);
    $('fPresetName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); savePreset(); } });
    $('fRestore').addEventListener('click', () => {
      const mode = session.mode;
      prefs.modes[mode] = clone(config.modes[mode].defaults);
      delete prefs.activePreset[mode];
      savePrefs();
      if (!timer.isActive(session)) session = timer.applySettings(session, settings(mode));
      saveSession();
      fillCustomize();
      renderStatic();
      syncAudio();
      kick();
      toast(config.modes[mode].label + ' defaults restored');
    });
    // Stop Enter in number fields from closing the dialog form.
    $('customizeForm').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
        e.preventDefault();
        e.target.dispatchEvent(new Event('change'));
      }
    });
    $('customizeDialog').addEventListener('close', () => {
      audio.stopPreview();
      updatePreviewBtn();
      $('customizeBtn').focus();
    });
    // Click on backdrop closes the sheet
    $('customizeDialog').addEventListener('click', (e) => {
      if (e.target === $('customizeDialog')) $('customizeDialog').close();
    });

    $('clearDataBtn').addEventListener('click', async () => {
      const ok = await confirmAction('Clear saved data?', 'This removes your preferences, presets and current session from this browser and reloads the page.', 'Clear data');
      if (!ok) return;
      storage.clearAll();
      location.reload();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (document.querySelector('dialog[open]')) return;
      const t = e.target;
      const tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (t && t.isContentEditable)) return;
      const onControl = tag === 'BUTTON' || tag === 'A';
      const k = e.key;
      if (k === ' ' || k === 'Spacebar') {
        if (onControl) return; // let the focused button handle it
        e.preventDefault();
        startPause();
      } else if (k === 'r' || k === 'R') {
        e.preventDefault();
        resetTimer();
      } else if (k === 'm' || k === 'M') {
        e.preventDefault();
        armAudio();
        toggleAllMute();
      } else if (k === 'c' || k === 'C') {
        e.preventDefault();
        openCustomize();
      } else if (k === '1' || k === '2' || k === '3') {
        e.preventDefault();
        switchMode(MODES[Number(k) - 1]);
      }
    });

    // First interaction after a reload re-enables sound for a restored session.
    const arm = () => {
      if (audioArmed) return;
      armAudio().then(() => { syncAudio(); updatePreviewBtn(); });
    };
    document.addEventListener('pointerdown', arm, { once: true, capture: true });
    document.addEventListener('keydown', arm, { once: true, capture: true });

    // Returning to the tab / page
    const onReturn = () => {
      if (document.hidden) { updateWakeLock(); return; }
      audio.resumeIfNeeded();
      check();
      syncAudio(); // re-align fades and bells with the wall clock
      renderStatic();
      updateWakeLock();
      kick();
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('pageshow', onReturn);
    window.addEventListener('focus', () => audio.resumeIfNeeded());

    // Sync between multiple open tabs of the same site.
    window.addEventListener('storage', (e) => {
      if (!e.key || e.key.indexOf(config.STORAGE_PREFIX) !== 0) return;
      prefs = loadPrefs();
      presets = loadPresets();
      const s = loadSession();
      if (s) session = s;
      renderStatic();
      syncAudio();
      kick();
    });
  }

  // ---------- init ----------
  function init() {
    if (TimerApp.scenes) TimerApp.scenes.build();
    if (!session || session.mode !== prefs.mode && !timer.isActive(session)) {
      session = timer.create(prefs.mode, settings(prefs.mode), 0);
    }
    prefs.mode = session.mode;
    wire();

    // Refresh recovery
    let restoredMsg = null;
    if (session.status === 'running') {
      const before = session;
      const res = timer.advance(session, settings(session.mode), Date.now());
      session = res.session;
      if (res.events.length) {
        const last = res.events[res.events.length - 1];
        restoredMsg = timer.phaseLabel(before) + ' finished at ' + clockTime(last.at) + '.';
        if (session.status === 'running') restoredMsg += ' ' + timer.phaseLabel(session) + ' is running.';
      } else {
        restoredMsg = 'Session restored. Tap anywhere to turn sound back on.';
      }
    } else if (session.status === 'paused') {
      restoredMsg = 'Your paused session was restored.';
    } else if (session.status === 'idle') {
      session = timer.applySettings(session, settings(session.mode));
    }
    saveSession();
    savePrefs();
    renderStatic();
    kick();
    if (restoredMsg) setTimeout(() => toast(restoredMsg, 5000), 300);
    if (!storage.available) {
      $('localNote').textContent = 'Local saving is unavailable in this browser mode, so settings will reset when you close the page.';
      $('storageStatus').textContent = 'This browser is blocking local storage (for example, in some private modes). The timer still works, but nothing can be saved.';
    }
    // Position the meditation glow behind the ring.
    const placeGlow = () => {
      const r = document.querySelector('.ring-wrap').getBoundingClientRect();
      document.documentElement.style.setProperty('--ring-top', (r.top + r.height / 2 + window.scrollY) + 'px');
      document.documentElement.style.setProperty('--ring-left', (r.left + r.width / 2) + 'px');
    };
    placeGlow();
    window.addEventListener('resize', placeGlow);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeGlow);
  }

  // Exposed for automated tests / future modules (read-only helpers).
  TimerApp.debug = {
    getSession: () => clone(session),
    getPrefs: () => clone(prefs),
    getPresets: () => clone(presets)
  };

  init();
})();

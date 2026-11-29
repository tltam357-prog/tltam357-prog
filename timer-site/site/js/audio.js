/*
 * Audio engine — everything is synthesized in the browser with the Web Audio
 * API. No audio files, no network requests.
 *
 * Graph:
 *   sound layers -> layerGain -> bgVolume -> bgFade -> muteGain -> master -> out
 *   bell partials -> partialEnv -> bellVolume -> muteGain
 *
 * The AudioContext is only created/resumed from a user gesture (unlock()).
 */
(function () {
  let ctx = null;
  let nodes = null;          // shared gain nodes
  let current = null;        // { id, layer } — the active background sound
  let preview = null;        // { id, layer, timer }
  let scheduledBells = [];   // oscillators scheduled for the future
  let muted = false;
  let bgVolume = 0.6;
  let bellVolume = 0.35;
  const buffers = {};

  // ---------- context ----------
  function ensureContext() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      // Lets iOS Safari (16.4+) play through the silent switch like media.
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch (e) { /* ignore */ }
    ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 1.6;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);

    const muteGain = ctx.createGain();
    muteGain.gain.value = muted ? 0 : 1;
    muteGain.connect(master);

    const bgFade = ctx.createGain();
    bgFade.gain.value = 1;
    bgFade.connect(muteGain);

    const bgVol = ctx.createGain();
    bgVol.gain.value = volCurve(bgVolume);
    bgVol.connect(bgFade);

    const bellVol = ctx.createGain();
    bellVol.gain.value = volCurve(bellVolume);
    bellVol.connect(muteGain);

    const previewVol = ctx.createGain();
    previewVol.gain.value = volCurve(bgVolume);
    previewVol.connect(muteGain);

    nodes = { master, muteGain, bgFade, bgVol, bellVol, previewVol };
    return ctx;
  }

  // Perceptual-ish volume curve for sliders (0..1).
  function volCurve(v) {
    v = Math.max(0, Math.min(1, v));
    return v * v;
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return Promise.resolve(false);
    if (c.state !== 'running') {
      return c.resume().then(() => true).catch(() => false);
    }
    return Promise.resolve(true);
  }

  function wallToCtx(wallMs) {
    return ctx.currentTime + Math.max(0, (wallMs - Date.now()) / 1000);
  }

  // ---------- noise buffers ----------
  function noiseBuffer(kind) {
    if (buffers[kind]) return buffers[kind];
    const rate = ctx.sampleRate;
    const seconds = kind === 'drops' || kind === 'softdrops' ? 5 : 6;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      if (kind === 'white') {
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } else if (kind === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        }
      } else if (kind === 'brown') {
        let last = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          last = (last + 0.02 * w) / 1.02;
          d[i] = last * 3.5;
        }
      } else if (kind === 'drops' || kind === 'softdrops') {
        // Sparse, short decaying bursts: individual raindrops.
        const count = kind === 'drops' ? 260 : 110;
        for (let n = 0; n < count; n++) {
          const start = Math.floor(Math.random() * (len - rate * 0.03));
          const dur = Math.floor(rate * (0.004 + Math.random() * 0.012));
          const amp = 0.15 + Math.random() * 0.5;
          for (let i = 0; i < dur; i++) {
            d[start + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / (dur / 4));
          }
        }
      }
      // Smooth the loop seam to avoid a click.
      const fade = Math.floor(rate * 0.05);
      for (let i = 0; i < fade; i++) {
        const k = i / fade;
        d[i] *= k;
        d[len - 1 - i] *= k;
      }
    }
    buffers[kind] = buf;
    return buf;
  }

  function loopSource(kind) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(kind);
    src.loop = true;
    // Random offset so restarted loops don't sound identical.
    src._offset = Math.random() * src.buffer.duration;
    return src;
  }

  function filter(type, freq, q) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q != null) f.Q.value = q;
    return f;
  }

  function gain(v) {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  }

  // ---------- sound builders ----------
  // Each returns { out: GainNode, sources: [startable nodes] }
  function buildSound(id) {
    const out = gain(0);
    const sources = [];
    const add = (src) => { sources.push(src); return src; };

    if (id === 'rain' || id === 'softrain') {
      const soft = id === 'softrain';
      const hiss = add(loopSource('white'));
      hiss.connect(filter('highpass', soft ? 400 : 600))
        .connect(filter('lowpass', soft ? 3200 : 7000))
        .connect(gain(soft ? 0.16 : 0.22)).connect(out);
      const body = add(loopSource('pink'));
      body.connect(filter('lowpass', soft ? 900 : 1400)).connect(gain(soft ? 0.55 : 0.5)).connect(out);
      const drops = add(loopSource(soft ? 'softdrops' : 'drops'));
      drops.connect(filter('bandpass', soft ? 1800 : 2600, 0.8))
        .connect(gain(soft ? 0.35 : 0.5)).connect(out);
      // Slow gusts.
      const lfo = add(ctx.createOscillator());
      lfo.frequency.value = 0.07;
      const depth = gain(0.12);
      const bodyGain = gain(1);
      lfo.connect(depth).connect(bodyGain.gain);
      out.disconnect();
      const pre = out;
      const post = gain(0);
      pre.connect(bodyGain).connect(post);
      return { out: post, inner: pre, sources };
    }

    if (id === 'brown') {
      const src = add(loopSource('brown'));
      src.connect(filter('lowpass', 1200)).connect(gain(0.9)).connect(out);
      return { out, sources };
    }

    if (id === 'waves') {
      const src = add(loopSource('pink'));
      const lp = filter('lowpass', 700);
      const swell = gain(0.35);
      src.connect(lp).connect(swell).connect(out);
      const lfo = add(ctx.createOscillator());
      lfo.frequency.value = 0.085;
      const depth = gain(0.3);
      lfo.connect(depth).connect(swell.gain);
      const lfo2 = add(ctx.createOscillator());
      lfo2.frequency.value = 0.085;
      const fdepth = gain(450);
      lfo2.connect(fdepth).connect(lp.frequency);
      const under = add(loopSource('brown'));
      under.connect(filter('lowpass', 300)).connect(gain(0.35)).connect(out);
      return { out, sources };
    }

    if (id === 'tone432' || id === 'tone528') {
      const f = id === 'tone432' ? 432 : 528;
      const o1 = add(ctx.createOscillator());
      o1.type = 'sine';
      o1.frequency.value = f;
      o1.connect(gain(0.18)).connect(out);
      const o2 = add(ctx.createOscillator());
      o2.type = 'sine';
      o2.frequency.value = f / 2;
      o2.connect(gain(0.07)).connect(out);
      // Very gentle slow swell.
      const lfo = add(ctx.createOscillator());
      lfo.frequency.value = 0.1;
      const trem = gain(1);
      const depth = gain(0.12);
      lfo.connect(depth).connect(trem.gain);
      out.disconnect();
      const post = gain(0);
      out.connect(trem).connect(post);
      return { out: post, inner: out, sources };
    }

    // silence
    return { out, sources };
  }

  function startLayer(id, destination, fadeIn) {
    if (id === 'silence') return null;
    const layer = buildSound(id);
    if (layer.inner) layer.inner.gain.value = 1;
    layer.out.connect(destination);
    const t = ctx.currentTime;
    layer.sources.forEach((s) => {
      if (s.buffer) s.start(t, s._offset || 0);
      else s.start(t);
    });
    layer.out.gain.setValueAtTime(0, t);
    layer.out.gain.linearRampToValueAtTime(1, t + (fadeIn || 1.5));
    layer.id = id;
    return layer;
  }

  function stopLayer(layer, fadeOut) {
    if (!layer || !ctx) return;
    const t = ctx.currentTime;
    const dur = fadeOut == null ? 0.6 : fadeOut;
    try {
      layer.out.gain.cancelScheduledValues(t);
      layer.out.gain.setValueAtTime(layer.out.gain.value, t);
      layer.out.gain.linearRampToValueAtTime(0, t + dur);
    } catch (e) { /* ignore */ }
    layer.sources.forEach((s) => {
      try { s.stop(t + dur + 0.05); } catch (e) { /* ignore */ }
    });
    setTimeout(() => {
      try { layer.out.disconnect(); } catch (e) { /* ignore */ }
    }, (dur + 0.2) * 1000);
  }

  // ---------- background (session) sound ----------
  function startBackground(id) {
    if (!ensureContext()) return;
    stopPreview();
    if (current && current.id === id) return;
    if (current) stopLayer(current.layer, 0.8);
    current = { id, layer: startLayer(id, nodes.bgVol, 2) };
  }

  function stopBackground(fadeOut) {
    if (current) stopLayer(current.layer, fadeOut);
    current = null;
    if (nodes) {
      const g = nodes.bgFade.gain;
      const t = ctx.currentTime + (fadeOut || 0.6) + 0.1;
      g.cancelScheduledValues(ctx.currentTime);
      g.setValueAtTime(g.value, ctx.currentTime);
      g.setValueAtTime(1, t);
    }
  }

  // Ramp background audio to silence so it reaches 0 exactly at endWallMs.
  function scheduleFade(endWallMs, fadeSeconds) {
    if (!ctx || !nodes) return;
    const g = nodes.bgFade.gain;
    const now = ctx.currentTime;
    const remain = (endWallMs - Date.now()) / 1000;
    const fade = Math.max(1, fadeSeconds);
    g.cancelScheduledValues(now);
    if (remain <= 0) {
      g.setValueAtTime(0, now);
      return;
    }
    if (remain <= fade) {
      g.setValueAtTime(remain / fade, now);
      g.linearRampToValueAtTime(0, now + remain);
    } else {
      g.setValueAtTime(1, now);
      g.setValueAtTime(1, now + remain - fade);
      g.linearRampToValueAtTime(0, now + remain);
    }
  }

  function clearFade() {
    if (!ctx || !nodes) return;
    const g = nodes.bgFade.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setValueAtTime(1, ctx.currentTime);
  }

  // ---------- bells ----------
  const BELLS = {
    chime: { base: 1046.5, partials: [[1, 1], [2.76, 0.4], [5.4, 0.18], [8.93, 0.08]], decay: 3.2, attack: 0.004 },
    bowl: { base: 293.66, partials: [[1, 1], [1.006, 0.6], [2.71, 0.45], [5.15, 0.2], [8.4, 0.08]], decay: 7, attack: 0.02 },
    gong: { base: 130.81, partials: [[1, 1], [1.48, 0.5], [2.1, 0.4], [2.9, 0.25], [4.2, 0.12]], decay: 7.5, attack: 0.05 }
  };

  function playBell(type, opts) {
    if (!ensureContext()) return null;
    opts = opts || {};
    const spec = BELLS[type] || BELLS.chime;
    const when = opts.atWallMs ? wallToCtx(opts.atWallMs) : ctx.currentTime + 0.02;
    const level = opts.level == null ? 1 : opts.level;
    const dest = opts.preview ? nodes.previewBell || nodes.bellVol : nodes.bellVol;
    const oscs = [];
    const strike = opts.strikes || 1;
    for (let s = 0; s < strike; s++) {
      const t0 = when + s * 2.2;
      spec.partials.forEach(([ratio, amp], i) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = spec.base * ratio;
        const env = ctx.createGain();
        const peak = 0.32 * amp * level;
        const decay = spec.decay / (1 + i * 0.6);
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.exponentialRampToValueAtTime(peak, t0 + spec.attack);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + spec.attack + decay);
        o.connect(env).connect(dest);
        o.start(t0);
        o.stop(t0 + spec.attack + decay + 0.1);
        oscs.push(o);
      });
    }
    const handle = { oscs, at: when };
    if (opts.atWallMs) scheduledBells.push(handle);
    return handle;
  }

  function cancelScheduledBells() {
    if (!ctx) return;
    const now = ctx.currentTime;
    scheduledBells.forEach((h) => {
      if (h.at > now) h.oscs.forEach((o) => { try { o.stop(); } catch (e) { /* ignore */ } });
    });
    scheduledBells = [];
  }

  function hasPendingBell() {
    if (!ctx) return false;
    const now = ctx.currentTime;
    return scheduledBells.some((h) => h.at > now - 0.5);
  }

  // ---------- preview ----------
  function startPreview(id, seconds, onEnd) {
    if (!ensureContext()) return;
    stopPreview();
    nodes.previewVol.gain.value = volCurve(bgVolume);
    const layer = startLayer(id, nodes.previewVol, 0.6);
    const dur = (seconds || 5) * 1000;
    const timer = setTimeout(() => {
      stopPreview();
      if (onEnd) onEnd();
    }, dur);
    preview = { id, layer, timer, onEnd };
  }

  function stopPreview() {
    if (!preview) return;
    clearTimeout(preview.timer);
    stopLayer(preview.layer, 0.5);
    const cb = preview.onEnd;
    preview = null;
    if (cb) cb();
  }

  // ---------- volume / mute ----------
  function setVolume(v) {
    bgVolume = v;
    if (!ctx) return;
    const t = ctx.currentTime;
    [nodes.bgVol, nodes.previewVol].forEach((n) => {
      n.gain.cancelScheduledValues(t);
      n.gain.setTargetAtTime(volCurve(v), t, 0.05);
    });
  }

  function setBellVolume(v) {
    bellVolume = v;
    if (!ctx) return;
    nodes.bellVol.gain.setTargetAtTime(volCurve(v), ctx.currentTime, 0.05);
  }

  function setMuted(m) {
    muted = !!m;
    if (!ctx) return;
    nodes.muteGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.08);
  }

  TimerApp.audio = {
    unlock,
    isReady: () => !!ctx && ctx.state === 'running',
    contextState: () => (ctx ? ctx.state : 'none'),
    resumeIfNeeded() {
      if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
    },
    startBackground,
    stopBackground,
    currentSound: () => (current ? current.id : null),
    scheduleFade,
    clearFade,
    playBell,
    cancelScheduledBells,
    hasPendingBell,
    startPreview,
    stopPreview,
    isPreviewing: () => !!preview,
    previewId: () => (preview ? preview.id : null),
    setVolume,
    setBellVolume,
    setMuted,
    isMuted: () => muted,
    debugGains() {
      if (!nodes) return null;
      return {
        bgVol: nodes.bgVol.gain.value,
        bgFade: nodes.bgFade.gain.value,
        bell: nodes.bellVol.gain.value,
        mute: nodes.muteGain.gain.value
      };
    }
  };
})();

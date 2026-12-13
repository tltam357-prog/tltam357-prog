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
  // Long mono buffers that loop seamlessly: the tail is equal-power
  // crossfaded into the head, so there is no gap, click or volume dip at the
  // loop point. Each layer uses a different, "awkward" length so the layers
  // never line up and the overall texture doesn't audibly repeat.
  const LENGTHS = { white: 19.3, pink: 23.7, brown: 29.1, drops: 13.9, drops2: 17.3, softdrops: 15.7, softdrops2: 21.1 };

  function noiseBuffer(kind) {
    if (buffers[kind]) return buffers[kind];
    const rate = ctx.sampleRate;
    const isDrops = kind.indexOf('drops') >= 0;
    const len = Math.floor(rate * LENGTHS[kind]);
    const xf = Math.floor(rate * (isDrops ? 0.25 : 1.5)); // crossfade length
    const total = len + xf;
    const d = new Float32Array(total);
    if (kind === 'white') {
      for (let i = 0; i < total; i++) d[i] = Math.random() * 2 - 1;
    } else if (kind === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < total; i++) {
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
      for (let i = 0; i < total; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    } else {
      // Sparse, short decaying bursts: individual raindrops, randomly spaced.
      const perSecond = kind.indexOf('soft') === 0 ? 22 : 52;
      const count = Math.round(perSecond * total / rate);
      for (let n = 0; n < count; n++) {
        const start = Math.floor(Math.random() * (total - rate * 0.03));
        const dur = Math.floor(rate * (0.004 + Math.random() * 0.012));
        const amp = 0.15 + Math.random() * 0.5;
        for (let i = 0; i < dur; i++) {
          d[start + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / (dur / 4));
        }
      }
    }
    // Equal-power crossfade: blend samples [len, len+xf) into [0, xf).
    // Sample len-1 is then followed (on loop) by a sample that continues it.
    for (let i = 0; i < xf; i++) {
      const t = (i / xf) * Math.PI / 2;
      d[i] = d[i] * Math.sin(t) + d[len + i] * Math.cos(t);
    }
    const buf = ctx.createBuffer(1, len, rate);
    buf.getChannelData(0).set(d.subarray(0, len));
    buffers[kind] = buf;
    return buf;
  }

  // A stereo loop from one mono buffer: left and right play the buffer from
  // far-apart random positions, so the two sides are uncorrelated.
  function stereoLoop(kind, sources) {
    const buf = noiseBuffer(kind);
    const merger = ctx.createChannelMerger(2);
    const base = Math.random() * buf.duration;
    [0, 1].forEach((ch) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src._offset = (base + ch * buf.duration * (0.37 + Math.random() * 0.26)) % buf.duration;
      src.connect(merger, 0, ch);
      sources.push(src);
    });
    return merger;
  }

  // Two slow oscillators at unrelated rates, summed: a gentle, non-repeating wander.
  function wander(sources, target, rateA, depthA, rateB, depthB) {
    [[rateA, depthA], [rateB, depthB]].forEach(([r, dpt]) => {
      const o = ctx.createOscillator();
      o.frequency.value = r;
      const g = ctx.createGain();
      g.gain.value = dpt;
      o.connect(g).connect(target);
      sources.push(o);
    });
  }

  function filter(type, freq, q) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q != null) f.Q.value = q;
    return f;
  }

  function peaking(freq, q, db) {
    const f = filter('peaking', freq, q);
    f.gain.value = db;
    return f;
  }

  // A smooth random control signal (range about -1..1) that wanders `rate`
  // times per second and loops seamlessly, scaled by `amount`. Used to make
  // filter frequencies wander like moving water.
  function randomControl(sources, rate, seconds, amount) {
    const sr = 3000, n = Math.floor(sr * seconds), pts = Math.round(seconds * rate);
    const v = []; for (let i = 0; i < pts; i++) v.push(Math.random() * 2 - 1);
    v.push(v[0]); // wrap so the loop is seamless
    const buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) {
      const x = (i / n) * pts, k = Math.floor(x), f = (1 - Math.cos((x - k) * Math.PI)) / 2;
      d[i] = v[k] * (1 - f) + v[k + 1] * f;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    sources.push(src);
    const g = gain(amount);
    src.connect(g);
    return g;
  }

  // ---------- forest creek ----------
  // A gentle creek (resonant filters on noise whose pitch wanders randomly,
  // which is what makes water "babble"), plus occasional quiet birdsong
  // from random directions. Birds are random, so nothing repeats.
  function buildForest(out, sources) {
    const water = gain(1);
    // Soft wash underneath.
    stereoLoop('pink', sources).connect(filter('lowpass', 1600)).connect(filter('highpass', 120)).connect(gain(0.32)).connect(water);
    // Babbling voices: each a resonant band whose centre frequency wanders.
    // [centre Hz, wobbles per second, loop seconds, wander Hz, pan]
    const voices = [[520, 4.3, 23.3, 180, -0.5], [900, 5.9, 19.7, 300, 0.45], [1500, 7.7, 17.1, 480, -0.2], [2500, 9.1, 13.3, 700, 0.3]];
    voices.forEach(([base, rate, secs, depth, pan], i) => {
      const bp = filter('bandpass', base, 4 + i);
      randomControl(sources, rate, secs, depth).connect(bp.frequency);
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const src = stereoLoop('white', sources);
      const g = gain([0.5, 0.42, 0.28, 0.12][i]);
      src.connect(bp).connect(g);
      if (p) { p.pan.value = pan; g.connect(p).connect(water); } else g.connect(water);
    });
    // The creek's overall level drifts very slightly.
    const drift = gain(1);
    wander(sources, drift.gain, 0.053, 0.06, 0.031, 0.05);
    water.connect(drift).connect(gain(1.35)).connect(out);

    // Birds: through a soft lowpass and a short, quiet echo for a sense of distance.
    const birds = gain(1);
    const soften = filter('lowpass', 6500);
    birds.connect(soften).connect(out);
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.13;
    const fb = gain(0.22);
    soften.connect(delay).connect(filter('lowpass', 3500)).connect(fb).connect(delay);
    fb.connect(gain(0.6)).connect(out);
    sources.push(birdScheduler(birds));
  }

  // A "source" with start()/stop() that schedules short bird phrases at
  // random intervals (every ~4–14 s), each from a random direction.
  function birdScheduler(dest) {
    let timer = null, stopAt = Infinity;
    const songs = [
      // [notes, gap(s)] — each note: [startHz, endHz, dur(s)]
      () => [[[3200, 4300, 0.07], [3300, 4400, 0.07], [3400, 4500, 0.07]], 0.11],   // rising tweets
      () => [[[5200, 3600, 0.045], [5100, 3500, 0.045]], 0.16],                     // chip-chip
      () => [[[2600, 2600, 0.22], [2050, 2000, 0.3]], 0.06],                        // two-note whistle
      () => [[[3800, 3000, 0.05], [3900, 3100, 0.05], [4000, 3200, 0.05], [3600, 2800, 0.09]], 0.07], // trill
      () => [[[2900, 3700, 0.16]], 0]                                               // single soft call
    ];
    function phrase(t) {
      const [notes, gap] = songs[Math.floor(Math.random() * songs.length)]();
      const pitch = 0.88 + Math.random() * 0.24;
      const vol = 0.035 + Math.random() * 0.03;
      const out = gain(1);
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.random() * 1.6 - 0.8;
        out.connect(p).connect(dest);
      } else out.connect(dest);
      notes.forEach(([f0, f1, d]) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(f0 * pitch, t);
        o.frequency.exponentialRampToValueAtTime(f1 * pitch, t + d);
        const env = gain(0);
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(vol, t + Math.min(0.015, d / 3));
        env.gain.setTargetAtTime(0, t + d * 0.6, d / 4);
        o.connect(env).connect(out);
        o.start(t);
        o.stop(t + d + 0.2);
        t += d + gap;
      });
      setTimeout(() => { try { out.disconnect(); } catch (e) { /* ignore */ } }, (t - ctx.currentTime + 1) * 1000);
    }
    function next(delay) {
      timer = setTimeout(() => {
        const t = ctx.currentTime + 0.05;
        if (t >= stopAt) return;
        phrase(t);
        // Sometimes a quick reply from another bird.
        if (Math.random() < 0.3) phrase(t + 0.8 + Math.random() * 1.2);
        next(4000 + Math.random() * 10000);
      }, delay);
    }
    return {
      start() { stopAt = Infinity; next(1500 + Math.random() * 4000); },
      stop(t) { stopAt = t == null ? 0 : t; clearTimeout(timer); timer = null; }
    };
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
      const mix = gain(1); // everything goes through here, then gust swell
      stereoLoop('white', sources)
        .connect(filter('highpass', soft ? 400 : 600))
        .connect(filter('lowpass', soft ? 3200 : 7000))
        .connect(gain(soft ? 0.16 : 0.22)).connect(mix);
      stereoLoop('pink', sources)
        .connect(filter('lowpass', soft ? 900 : 1400))
        .connect(gain(soft ? 0.55 : 0.5)).connect(mix);
      // Two drop layers with different lengths and pitches.
      stereoLoop(soft ? 'softdrops' : 'drops', sources)
        .connect(filter('bandpass', soft ? 1800 : 2600, 0.8))
        .connect(gain(soft ? 0.25 : 0.36)).connect(mix);
      stereoLoop(soft ? 'softdrops2' : 'drops2', sources)
        .connect(filter('bandpass', soft ? 1300 : 1900, 0.9))
        .connect(gain(soft ? 0.22 : 0.3)).connect(mix);
      // Slow, irregular gusts.
      const gust = gain(1);
      wander(sources, gust.gain, 0.067, 0.08, 0.0413, 0.06);
      mix.connect(gust).connect(out);
      return { out, sources };
    }

    if (id === 'brown') {
      stereoLoop('brown', sources).connect(filter('lowpass', 1200)).connect(gain(0.9)).connect(out);
      return { out, sources };
    }

    if (id === 'waves') {
      const lp = filter('lowpass', 700);
      const swell = gain(0.42);
      stereoLoop('pink', sources).connect(lp).connect(swell).connect(out);
      // Irregular wave rhythm: two unrelated slow swells (not one fixed cycle).
      // The swell never drops below ~half volume, so there is always a soft wash.
      wander(sources, swell.gain, 0.083, 0.13, 0.0517, 0.09);
      wander(sources, lp.frequency, 0.083, 280, 0.0517, 180);
      stereoLoop('brown', sources).connect(filter('lowpass', 300)).connect(gain(0.35)).connect(out);
      return { out, sources };
    }

    if (id === 'white') {
      // Slightly softened at the very top so it isn't harsh.
      stereoLoop('white', sources).connect(filter('lowpass', 9000)).connect(gain(0.2)).connect(out);
      return { out, sources };
    }

    if (id === 'pink') {
      // Equal energy per octave: softer and more natural than white noise.
      stereoLoop('pink', sources).connect(filter('lowpass', 12000)).connect(gain(0.6)).connect(out);
      return { out, sources };
    }

    if (id === 'green') {
      // "Green noise": energy centred in the mid range (~500 Hz), between
      // the hiss of white noise and the rumble of brown noise.
      stereoLoop('pink', sources)
        .connect(filter('highpass', 140, 0.6))
        .connect(filter('lowpass', 1300, 0.6))
        .connect(peaking(500, 1, 5))
        .connect(gain(0.75)).connect(out);
      return { out, sources };
    }

    if (id === 'forest') {
      buildForest(out, sources);
      return { out, sources };
    }

    if (id === 'tone432' || id === 'tone528' || id === 'tone963') {
      const f = id === 'tone432' ? 432 : id === 'tone528' ? 528 : 963;
      const o1 = add(ctx.createOscillator());
      o1.type = 'sine';
      o1.frequency.value = f;
      // Higher tones sound louder, so 963 Hz is kept a little quieter.
      o1.connect(gain(f > 900 ? 0.12 : 0.18)).connect(out);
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

/*
 * Timer engine — pure logic, no DOM and no audio.
 * Time is always derived from wall-clock timestamps (Date.now()), never from
 * counting ticks, so throttled/background tabs and reloads don't drift.
 *
 * Session shape (also what gets saved for refresh recovery):
 * {
 *   mode: 'focus' | 'meditation' | 'winddown',
 *   phase: 'main' | 'focus' | 'short' | 'long',
 *   status: 'idle' | 'running' | 'paused' | 'done',
 *   durationMs, endAt (running only), remainingMs (idle/paused/done),
 *   completedFocus: number of focus sessions finished in the current cycle
 * }
 */
(function () {
  const MIN = 60000;

  function phaseDurationMs(mode, phase, s) {
    if (mode === 'focus') {
      if (phase === 'short') return s.shortBreakMinutes * MIN;
      if (phase === 'long') return s.longBreakMinutes * MIN;
    }
    return s.minutes * MIN;
  }

  function create(mode, settings, completedFocus) {
    const phase = mode === 'focus' ? 'focus' : 'main';
    const d = phaseDurationMs(mode, phase, settings);
    return {
      mode,
      phase,
      status: 'idle',
      durationMs: d,
      remainingMs: d,
      endAt: null,
      completedFocus: completedFocus || 0
    };
  }

  function remaining(sess, now) {
    if (sess.status === 'running') return Math.max(0, sess.endAt - now);
    return Math.max(0, sess.remainingMs);
  }

  function start(sess, now) {
    if (sess.status === 'running') return sess;
    let rem = sess.status === 'done' ? sess.durationMs : sess.remainingMs;
    if (rem <= 0) rem = sess.durationMs;
    return Object.assign({}, sess, { status: 'running', endAt: now + rem, remainingMs: rem });
  }

  function pause(sess, now) {
    if (sess.status !== 'running') return sess;
    return Object.assign({}, sess, { status: 'paused', remainingMs: remaining(sess, now), endAt: null });
  }

  function reset(sess, settings) {
    const d = phaseDurationMs(sess.mode, sess.phase, settings);
    return Object.assign({}, sess, { status: 'idle', durationMs: d, remainingMs: d, endAt: null });
  }

  // Apply a settings change to a session that isn't running/paused.
  function applySettings(sess, settings) {
    if (sess.status === 'running' || sess.status === 'paused') return sess;
    return reset(sess, settings);
  }

  /*
   * What comes after the current phase completes at time `at`.
   * Returns the new session. `autoStarted` tells the caller whether the next
   * phase began automatically (its start time is exactly `at`, so a long
   * absence chains correctly).
   */
  function next(sess, settings, at) {
    if (sess.mode !== 'focus') {
      return Object.assign({}, sess, { status: 'done', remainingMs: 0, endAt: null });
    }
    let phase;
    let completed = sess.completedFocus;
    let run = false;
    if (sess.phase === 'focus') {
      completed += 1;
      if (settings.breaks === 'off') {
        phase = 'focus';
        run = false;
      } else {
        phase = completed % settings.longBreakEvery === 0 ? 'long' : 'short';
        run = settings.breaks === 'auto';
      }
    } else {
      if (sess.phase === 'long') completed = 0;
      phase = 'focus';
      run = !!settings.autoStartFocus;
    }
    const d = phaseDurationMs('focus', phase, settings);
    const out = {
      mode: 'focus',
      phase,
      durationMs: d,
      completedFocus: completed,
      status: run ? 'running' : 'idle',
      endAt: run ? at + d : null,
      remainingMs: d
    };
    if (settings.breaks === 'off' && sess.phase === 'focus') {
      // Show a completed state for the finished focus session.
      out.status = 'done';
      out.remainingMs = 0;
      out.durationMs = phaseDurationMs('focus', 'focus', settings);
      out.completedFocus = completed % settings.longBreakEvery;
    }
    return out;
  }

  // Skip the current phase immediately (used for "Skip break").
  function skip(sess, settings, now) {
    const s = next(sess, settings, now);
    if (s.status === 'running') return s;
    return s;
  }

  /*
   * Bring a session up to date. Returns { session, events } where events is
   * a list of completed phases ({ phase, at }) in order — possibly several if
   * the page was asleep through a break that auto-started.
   */
  function advance(sess, settings, now) {
    const events = [];
    let s = sess;
    let guard = 0;
    while (s.status === 'running' && now >= s.endAt && guard < 100) {
      const at = s.endAt;
      events.push({ phase: s.phase, mode: s.mode, at });
      s = next(s, settings, at);
      guard++;
    }
    return { session: s, events };
  }

  function isActive(sess) {
    return sess.status === 'running' || sess.status === 'paused';
  }

  function format(ms) {
    const total = Math.ceil(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const sec = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? h + ':' + pad(m) + ':' + pad(sec) : pad(m) + ':' + pad(sec);
  }

  function phaseLabel(sess) {
    if (sess.mode === 'focus') {
      if (sess.phase === 'short') return 'Short break';
      if (sess.phase === 'long') return 'Long break';
      return 'Focus';
    }
    return sess.mode === 'meditation' ? 'Meditation' : 'Wind Down';
  }

  TimerApp.timer = {
    create, start, pause, reset, skip, advance, remaining, applySettings,
    phaseDurationMs, isActive, format, phaseLabel
  };
})();

/*
 * Local storage adapter. Everything is saved only in this browser on this
 * device (window.localStorage). No cookies, no server.
 *
 * Interface (keep it stable so an account-sync adapter can replace it later):
 *   load(key, fallback) -> value
 *   save(key, value)    -> boolean
 *   remove(key)
 *   clearAll()
 *   available           -> boolean
 */
(function () {
  const prefix = TimerApp.config.STORAGE_PREFIX;
  let ls = null;
  try {
    ls = window.localStorage;
    const t = prefix + '__test';
    ls.setItem(t, '1');
    ls.removeItem(t);
  } catch (e) {
    ls = null;
  }

  TimerApp.storage = {
    available: !!ls,
    load(key, fallback) {
      if (!ls) return fallback;
      try {
        const raw = ls.getItem(prefix + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    save(key, value) {
      if (!ls) return false;
      try {
        ls.setItem(prefix + key, JSON.stringify(value));
        return true;
      } catch (e) {
        return false;
      }
    },
    remove(key) {
      if (!ls) return;
      try { ls.removeItem(prefix + key); } catch (e) { /* ignore */ }
    },
    clearAll() {
      if (!ls) return;
      try {
        Object.keys(ls)
          .filter((k) => k.indexOf(prefix) === 0)
          .forEach((k) => ls.removeItem(k));
      } catch (e) { /* ignore */ }
    }
  };
})();

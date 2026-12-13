/*
 * App configuration.
 * Site name: MomentLogix. To rename, change APP_NAME here and the visible
 * text in index.html / privacy.html.
 *
 * Future extension points (intentionally NOT implemented yet):
 *  - Accounts / sync: implement a new adapter with the same interface as
 *    TimerApp.storage (see storage.js) and swap it in there.
 *  - Subscriptions: gate features by checking a capability object here.
 *  - Advertising: add markup in the supporting-content area below the timer
 *    and update privacy.html before enabling any third-party script.
 */
window.TimerApp = window.TimerApp || {};

TimerApp.config = {
  APP_NAME: 'MomentLogix',
  // Kept as 'timer.v1.' so settings saved before the rename still load.
  STORAGE_PREFIX: 'timer.v1.',

  modes: {
    focus: {
      label: 'Focus',
      defaults: {
        minutes: 25,
        sound: 'rain',
        soundVolume: 0.6,
        bellVolume: 0.35,
        bell: 'chime',
        fadeSeconds: 8,
        breaks: 'auto', // 'auto' | 'manual' | 'off'
        shortBreakMinutes: 5,
        longBreakMinutes: 15,
        longBreakEvery: 4,
        autoStartFocus: false
      }
    },
    meditation: {
      label: 'Meditation',
      defaults: {
        minutes: 10,
        sound: 'tone432',
        soundVolume: 0.55,
        bellVolume: 0.3,
        bell: 'bowl',
        fadeSeconds: 10,
        intervalBellMinutes: 0,
        startBell: true
      }
    },
    winddown: {
      label: 'Wind Down',
      defaults: {
        minutes: 20,
        sound: 'softrain',
        soundVolume: 0.6,
        bellVolume: 0.3,
        bell: 'bowl',
        fadeSeconds: 10,
        windDownFadeMinutes: 5
      }
    }
  },

  globalDefaults: {
    keepAwake: false,
    bgMuted: false,
    bellMuted: false
  },

  sounds: [
    { id: 'silence', label: 'Silence' },
    { id: 'rain', label: 'Rain' },
    { id: 'softrain', label: 'Soft rain' },
    { id: 'waves', label: 'Ocean waves' },
    { id: 'forest', label: 'Forest creek' },
    { id: 'white', label: 'White noise' },
    { id: 'pink', label: 'Pink noise' },
    { id: 'green', label: 'Green noise' },
    { id: 'brown', label: 'Brown noise' },
    { id: 'tone432', label: '432 Hz tone' },
    { id: 'tone528', label: '528 Hz tone' },
    { id: 'tone963', label: '963 Hz tone' }
  ],

  bells: [
    { id: 'chime', label: 'Bright chime' },
    { id: 'bowl', label: 'Singing bowl' },
    { id: 'gong', label: 'Soft gong' }
  ],

  limits: {
    minutes: [1, 180],
    breakMinutes: [1, 60],
    longBreakEvery: [2, 8]
  }
};

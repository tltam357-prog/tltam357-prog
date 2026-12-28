# MomentLogix — focus, meditation & wind-down timer

MomentLogix (live at [momentlogix.com](https://momentlogix.com/)) is a free, mobile-first timer site built with plain HTML, CSS and JavaScript. It has no server code, no build step, no accounts and no analytics. The only third-party service is Google AdSense (publisher `ca-pub-9316402811220333`), which the privacy page explains.

- **Upload-ready files:** everything in [`site/`](site/). The source is the same as the upload, so there's nothing to compile.
- **Upload ZIP:** [`dist/timer-site-upload.zip`](dist/timer-site-upload.zip) holds the contents of `site/`, with `index.html` at the top level.

## Uploading to SiteGround (File Manager)

These steps only add files to one site's folder. They don't touch DNS or any other website.

1. In **SiteGround Site Tools**, open the site you want to use. This should be a new or empty site, not an existing live site. Go to **Site → File Manager**.
2. Open `yourdomain.com/public_html/`.
   - If it contains a SiteGround placeholder (`default.html` or a starter `index.html`), delete it or rename it to something like `index-old.html`.
   - If the folder already holds a live website, **stop**. Uploading here would replace it.
3. Click **File Upload** and choose `timer-site-upload.zip`.
4. Right-click the uploaded ZIP and choose **Extract**. Extract it into `public_html` itself, not into a new subfolder. Then delete the ZIP.
5. Visit `https://yourdomain.com/` and test it. If you still see an old page, clear the SiteGround cache (**Speed → Caching → Flush Cache**).
6. Make sure HTTPS is on (**Security → SSL Manager** / **HTTPS Enforce**). Browsers allow the “Keep screen awake” option only on HTTPS.

## Automatic deploy from GitHub

`.github/workflows/deploy-timer-site.yml` (at the repository root) runs the automated checks, then copies `timer-site/site/` into your `public_html` over SSH. It never deletes files on the server.

It runs when `timer-site/site/` changes on `main`, or when you start it from **Actions → Deploy timer site → Run workflow**. A manual run has a **dry run** option that only connects and lists the files.

**One-time setup**

1. **Make a key.** On your computer, run `ssh-keygen -t ed25519 -f siteground-deploy -C "github deploy"` (a passphrase is optional). This creates `siteground-deploy` (private) and `siteground-deploy.pub` (public).
2. **Authorize it on SiteGround.** Go to **Site Tools → Devs → SSH Keys Manager → Import**, name it, and paste the contents of `siteground-deploy.pub`. Then open the key's **Actions → SSH Credentials** and note the **hostname**, **username** and **port** (normally 18765).
3. **Add GitHub secrets.** In the repository, go to **Settings → Secrets and variables → Actions → New repository secret**:

   | Secret | Value |
   |---|---|
   | `SITEGROUND_HOST` | hostname from step 2 |
   | `SITEGROUND_USER` | username from step 2 |
   | `SITEGROUND_SSH_KEY` | full contents of the private key file `siteground-deploy` |
   | `SITEGROUND_REMOTE_PATH` | `www/YOURDOMAIN.com/public_html` (must end in `public_html`) |
   | `SITEGROUND_PORT` | optional, only if not 18765 |
   | `SITEGROUND_KEY_PASSPHRASE` | optional, only if you set a passphrase |

4. **Optional approval step.** Under **Settings → Environments → production**, add yourself as a required reviewer. Each deploy will then wait for your click.
5. **Test it.** Run the workflow once with **dry run** ticked, and check that the listed server folder is the right one. Then run it for real, or merge to `main`.

After deleting the key file from your computer (or storing it safely), the only copy GitHub uses is the encrypted secret. To revoke access, delete the key in SiteGround's SSH Keys Manager.

### Exactly what goes in `public_html`

```
public_html/
├── index.html            ← main page (the timer)
├── privacy.html          ← privacy page
├── guides.html           ← guides hub (all guides by category, with dates)
├── about.html, faq.html, how-it-works.html  ← information pages
├── pomodoro-technique.html, meditation-for-beginners.html,
│   evening-wind-down-routine.html, noise-colors-explained.html,
│   focus-methods-compared.html, study-with-a-timer.html,
│   work-from-home-focus.html, desk-breathing-break.html  ← guides
├── sitemap.xml, robots.txt  ← help search engines find every page
├── ads.txt               ← authorizes Google AdSense to sell ads on this site
├── css/
│   └── styles.css
├── js/
│   ├── config.js         ← app name, defaults, sound list
│   ├── storage.js        ← local-only saving (localStorage)
│   ├── timer.js          ← timestamp-based timer engine
│   ├── audio.js          ← Web Audio sound + bell synthesis
│   └── app.js            ← UI controller
├── fonts/
│   ├── outfit-variable.woff2
│   └── OFL-Outfit.txt    ← font licence (keep with the font)
└── assets/
    ├── favicon.svg         ← logo mark (browser tab icon)
    ├── apple-touch-icon.png ← home-screen icon on phones
    ├── og-image.jpg        ← preview image when the link is shared
    ├── bg-focus.webp       bg-focus.jpg
    ├── bg-meditation.webp  bg-meditation.jpg
    └── bg-winddown.webp    bg-winddown.jpg
```

Do **not** upload `README.md`, `package.json`, `tests/`, `dist/` or `node_modules/`. They're for development only.

## What's included

- Three modes with their own themes and background artwork (your design images):
  - **Focus**: midnight blue, ivory text, amber accents, 25 minutes.
  - **Meditation**: plum, lavender glow, misty mountains, 10 minutes.
  - **Wind Down**: forest green, sage accents, moonlit lake, 20 minutes.
- Large circular countdown, Start / Pause / Resume, reset, and a tab-title countdown.
- Focus breaks: 5-minute short breaks and a 15-minute long break after every 4 focus sessions. Breaks can start automatically, start when you press Start, or be turned off. You can also auto-start the next focus session and skip a break.
- Sounds: silence, rain, soft rain, brown noise, ocean waves, forest creek (a gentle creek with occasional soft birdsong), white noise, pink noise, green noise, and 432 Hz / 528 Hz / 963 Hz tones. All are synthesized live with the Web Audio API, so no audio files are needed.
- Three bells (chime, singing bowl, soft gong). Background and bell volume are separate, each with its own mute. You can preview a sound and test a bell.
- The background sound fades gently at the end of every session. Wind Down can also fade over the last 1–10 minutes. Meditation has optional interval bells and a start bell.
- **Customize session** panel: durations, breaks, audio, bell, fade, keep-screen-awake, plus custom presets saved on the device. Preset chips appear under the tabs.
- You confirm before switching modes or resetting while a session is running or paused.
- A running or paused session survives a reload. Sessions that finished while the page was closed are reported.
- Keyboard: `Space` start/pause, `R` reset, `1`/`2`/`3` modes, `M` mute all, `C` customize, and arrow keys between tabs.
- Reduced-motion support, visible focus rings, ARIA labels, and contrast that passes WCAG AA checks (axe).

### How timing works

The engine stores an **end timestamp**, not a tick counter. Remaining time is always `endAt − Date.now()`, so throttled background tabs, a locked phone or a reload never cause drift. If several phases passed while the page was asleep (for example focus → auto break → focus ready), they're replayed in order from the stored timestamps. The ending bell is also scheduled on the audio clock, so it rings on time in a background tab while audio is running.

### Mobile background-audio limits

These are also explained to users on the page:

- Many mobile browsers suspend web audio when the screen locks or you switch apps. The countdown stays correct, but sound and the bell may not play until you come back.
- On iPhone, the silent switch or Low Power Mode may mute web audio on some iOS versions. The site asks iOS 16.4+ to treat its audio as media playback, which helps where supported.
- “Keep screen awake” uses the Screen Wake Lock API where the browser supports it.

## Developing / verifying

```bash
npm install          # only installs axe-core for the accessibility test
npm run serve        # http://localhost:8765
npm run verify       # 146 automated checks (Playwright + Chromium, fake clock)
npm run verify:audio # records each ambient sound and checks for loop seams / repetition
npm run zip          # rebuilds dist/timer-site-upload.zip from site/
```

`tests/verify.js` covers default durations, start/pause/resume, the focus → short break → long break cycle, skip break, reset and mode-switch confirmations, refresh recovery (running, paused, and ended-while-away), hidden-tab drift, chained phases after a long absence, customize/presets/persistence, sound preview, volume/mute gains, the end fade, keyboard shortcuts, mobile and desktop layouts at six screen sizes, reduced motion, axe WCAG A/AA in all three themes, the privacy page, and that no third-party requests are made.

## Extending later (not implemented)

The free version deliberately has no login, checkout, upgrade or ad features. The code is organised so these can be added cleanly:

- **App name:** change `APP_NAME` in `js/config.js`, plus the visible “MomentLogix” text in `index.html` and `privacy.html`. Saved settings use the `timer.v1.` storage prefix, kept from before the rename so nobody loses their settings.
- **Accounts / sync:** `js/storage.js` is a small adapter (`load`, `save`, `remove`, `clearAll`). A server-backed adapter with the same interface can replace or wrap it. Hosting a backend would need more than static hosting.
- **Subscriptions:** gate optional features through a capabilities object in `config.js`.
- **AdSense:** live. The AdSense script is in the `<head>` of every page (`index.html`, `privacy.html`, and the guides via `tools/build-pages.py`), and `site/ads.txt` authorizes Google. In AdSense, keep Auto ads away from the timer: turn off the anchor and vignette formats, and exclude the top of the page from ad placement. Google's consent message for the EEA, UK and Switzerland is turned on in AdSense under **Privacy & messaging**. If you change how ads or data are used, update `privacy.html`.
- If you add any of the above, update the privacy page so it stays accurate.

## Guides, contact and search engines

- The guides, the guides hub (`guides.html`), About, FAQ and How it works are generated from `tools/build-pages.py`, which holds their text. Edit there and run `python3 tools/build-pages.py`. It rewrites those pages, the newest-guides list on the main page and `sitemap.xml`. Guides carry a byline, publish and update dates, and Article structured data. To add a guide, copy a guide block, give it a new slug, category and dates, and re-run. The output is plain HTML, so the site itself still has no build step.
- Links like `./?mode=meditation` open the timer in that mode, unless a session is already running.
- Operator: MomentLogix is run by Caprice Logix, as stated in About, the footer and the privacy page. Contact email (main page and privacy page): info@CapriceLogix.com.
- After deploying, add the site in [Google Search Console](https://search.google.com/search-console) and submit `https://momentlogix.com/sitemap.xml`.

## Brand

The original logo files are in [`brand/`](brand/) (`momentlogix-mark.webp`, `momentlogix-logo.webp`). The site uses an SVG redraw of the mark (amber `#f2ad4f` on navy `#02244d`) so it stays sharp at any size: inline in the header of both pages, and in `assets/favicon.svg`. The wordmark is set in Outfit.

## Background images

The three backgrounds are the owner's own artwork (1024×1536 portrait). They're in `site/assets/` as WebP with a JPEG fallback: `bg-focus`, `bg-meditation` and `bg-winddown`.

To replace one, overwrite both files with a portrait image that has no UI in it. You can tune its framing with `background-position` in the `.scene-<mode>` rules in `css/styles.css`.

## Credits

- Background artwork and logo: owner-supplied designs.
- Font: [Outfit](https://github.com/Outfitio/Outfit-Fonts), SIL Open Font License 1.1 (`site/fonts/OFL-Outfit.txt`).
- All sounds are generated in code. No third-party audio is used.

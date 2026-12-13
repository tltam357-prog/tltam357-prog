#!/usr/bin/env python3
"""Builds the guide pages in site/ from the content below.
The output is plain static HTML (committed), so the site still has no build step;
re-run this only when editing a guide:  python3 tools/build-pages.py
"""
import os, re
SITE = os.path.join(os.path.dirname(__file__), '..', 'site')
MARK = open(os.path.join(SITE, 'assets', 'favicon.svg')).read()
MARK = re.search(r'<g color="[^"]+">(.*)</g>', MARK).group(1)
EMAIL = 'info@CapriceLogix.com'
THEME = {'focus': '#0a1830', 'meditation': '#3a1c4c', 'winddown': '#13291f'}

GUIDES = []  # (slug, short title, blurb) for the guide lists

def page(slug, mode, title, desc, h1, lede, body, updated='6 December 2026'):
    url = 'https://momentlogix.com/' + slug
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} — MomentLogix</title>
  <meta name="description" content="{desc}">
  <link rel="canonical" href="{url}">
  <meta name="theme-color" content="{THEME[mode]}">
  <meta name="color-scheme" content="dark">
  <link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="MomentLogix">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="https://momentlogix.com/assets/og-image.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="preload" href="fonts/outfit-variable.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="css/styles.css">
  <!-- Google AdSense (publisher ca-pub-9316402811220333). See privacy.html. -->
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9316402811220333" crossorigin="anonymous"></script>
</head>
<body data-mode="{mode}">
  <div class="scenes" aria-hidden="true"><div class="scene scene-{mode}"></div></div>
  <header class="topbar">
    <a class="brand" href="./" aria-label="MomentLogix home">
      <svg class="icon brand-mark" viewBox="0 0 100 100" aria-hidden="true">{MARK}</svg>
      <span class="brand-name">MomentLogix</span>
    </a>
    <a class="ghost-btn" style="display:inline-flex;align-items:center;text-decoration:none" href="./">Open timer</a>
  </header>

  <main class="doc">
    <article>
      <h1>{h1}</h1>
      <p class="lede">{lede}</p>
{body}
    </article>
    <aside class="info-card" aria-labelledby="more-h">
      <h2 id="more-h" style="margin-top:0">More guides</h2>
      <ul class="guide-list">
{{OTHERS}}
      </ul>
    </aside>
  </main>
  <footer class="doc-footer">
    <p><a href="./">Timer</a> · <a href="./#guides">Guides</a> · <a href="privacy.html">Privacy</a> · <a href="./#contact">Contact</a></p>
    <p class="fine">© 2026 MomentLogix, a Caprice Logix project · Last updated {updated}</p>
  </footer>
</body>
</html>
'''

pages = {}

# ---------------------------------------------------------------- Pomodoro
GUIDES.append(('pomodoro-technique.html', 'How to use the Pomodoro technique', 'Work in focused 25-minute blocks with short breaks in between.'))
pages['pomodoro-technique.html'] = page('pomodoro-technique.html', 'focus',
  'How to Use the Pomodoro Technique',
  'A practical guide to the Pomodoro technique: 25-minute focus sessions, short and long breaks, and how to adapt the method to the way you work.',
  'How to use the Pomodoro technique',
  'The Pomodoro technique breaks work into short, focused sessions separated by breaks. It is simple enough to start in the next five minutes, and flexible enough to adjust once you know what suits you.',
  '''
      <h2>Where it comes from</h2>
      <p>The method was developed by Francesco Cirillo in the late 1980s, when he was a university student. He used a tomato-shaped kitchen timer to give himself short, fixed stretches of study time — <em>pomodoro</em> is Italian for tomato, and the name stuck to both the method and each work session.</p>

      <h2>The basic method</h2>
      <ol class="steps">
        <li><strong>Pick one task.</strong> Choose something specific: “draft the introduction” rather than “work on the report”.</li>
        <li><strong>Set a timer for 25 minutes</strong> and work only on that task until it rings.</li>
        <li><strong>Take a 5-minute break.</strong> Stand up, stretch, refill your water, look out of the window — anything that is not the task.</li>
        <li><strong>Repeat.</strong> After four focus sessions, take a longer break of 15–30 minutes.</li>
      </ol>
      <p>That is the whole method. The value comes from the structure: a clear start, a clear end, and a promise to yourself that a break is never far away.</p>

      <h2>Why a fixed timer helps</h2>
      <p>Many people find it easier to start a task when they only have to commit to 25 minutes rather than to “finishing” it. The ticking clock also makes it more obvious when your attention drifts, so you can bring it back sooner. And because breaks are scheduled, it is easier to stop for one without feeling guilty — or to skip the urge to check your phone, because you know a break is coming.</p>

      <h2>Handling interruptions</h2>
      <p>Interruptions are the main thing that breaks a session. A few approaches that work well:</p>
      <ul class="plain">
        <li><strong>Write it down and carry on.</strong> If a thought pops up (“reply to that email”), jot it on a notepad and return to the task. Deal with the list during a break.</li>
        <li><strong>Silence notifications</strong> for the length of the session. Most phones and computers have a focus or do-not-disturb mode.</li>
        <li><strong>If you must stop,</strong> stop properly. Reset the timer and start a fresh session afterwards rather than counting a broken one.</li>
      </ul>

      <h2>Adapting it to your work</h2>
      <p>The 25/5 rhythm is a starting point, not a rule. Some ideas once you have tried the classic version for a few days:</p>
      <ul class="plain">
        <li><strong>Longer sessions</strong> (40–50 minutes) suit work that takes a while to get into, such as writing or programming.</li>
        <li><strong>Shorter sessions</strong> (10–15 minutes) are useful for tasks you have been putting off — the bar to start is very low.</li>
        <li><strong>Plan in sessions.</strong> Estimating tasks as “about three pomodoros” is often more realistic than estimating in hours.</li>
        <li><strong>Use breaks well.</strong> Moving away from the screen tends to feel more refreshing than switching to another screen.</li>
      </ul>

      <h2>Using MomentLogix for Pomodoro sessions</h2>
      <p>The <strong>Focus</strong> mode is set up for the classic method: 25-minute sessions, a 5-minute break after each one, and a 15-minute long break after every fourth session. Breaks can start automatically, wait for you to press Start, or be switched off. Open <em>Customize session</em> to change any of the durations and save your own presets.</p>
      <p>A steady background sound such as rain or brown noise can help mask distracting noise around you, and a gentle bell tells you when each session ends.</p>
      <p><a class="cta" href="./?mode=focus">Start a focus session</a></p>
''')

# ---------------------------------------------------------------- Meditation
GUIDES.append(('meditation-for-beginners.html', 'A beginner’s guide to a 10-minute meditation', 'A simple breath-focused practice you can start today.'))
pages['meditation-for-beginners.html'] = page('meditation-for-beginners.html', 'meditation',
  'A Beginner’s Guide to a 10-Minute Meditation',
  'A simple, step-by-step guide to a 10-minute breath-focused meditation for beginners, with tips for posture, wandering thoughts and building a habit.',
  'A beginner’s guide to a 10-minute meditation',
  'You do not need special equipment, a quiet retreat or an hour a day to try meditation. Ten minutes and a timer is enough to begin.',
  '''
      <h2>Before you start</h2>
      <p>Choose a time when you are unlikely to be interrupted — first thing in the morning and the start of a lunch break are popular. Silence your phone, or put it in another room once the timer is running. Sit somewhere you can be comfortable for ten minutes.</p>

      <h3>Posture</h3>
      <p>Sit on a chair with your feet flat on the floor, or on a cushion on the floor. Let your back be upright but not stiff, as if your head were gently lifted by a thread. Rest your hands on your thighs or in your lap. You can close your eyes, or keep them open and let your gaze rest softly on the floor a little in front of you.</p>

      <h2>A simple 10-minute practice</h2>
      <ol class="steps">
        <li><strong>Settle in (about 1 minute).</strong> Notice the contact of your body with the chair or floor. Let your shoulders drop.</li>
        <li><strong>Find the breath (about 1 minute).</strong> Notice where you feel your breathing most clearly — the nostrils, the chest, or the rise and fall of the belly. There is no need to change how you breathe.</li>
        <li><strong>Rest attention on the breath (about 7 minutes).</strong> Follow each breath in and each breath out. Some people find it helpful to count breaths silently from one to ten and then start again.</li>
        <li><strong>Notice when the mind wanders</strong> — it will, many times. When you realize you are thinking about something else, simply note “thinking” and return to the next breath.</li>
        <li><strong>Close gently (about 1 minute).</strong> When the bell sounds, widen your attention to the room around you, the sounds, and your body, before you get up.</li>
      </ol>

      <h2>“My mind won’t stop wandering”</h2>
      <p>This is the most common worry, and it is completely normal. A wandering mind is not a sign that you are doing it wrong — noticing that you have wandered and coming back <em>is</em> the practice. Each return is like one repetition of an exercise. Some sessions will feel calm and some will feel busy; both count.</p>

      <h2>Other common questions</h2>
      <h3>Should I meditate with sound or in silence?</h3>
      <p>Either works. Silence is traditional, but a soft, steady background — a gentle tone or soft rain — can make it easier to settle if your surroundings are noisy. Keep the volume low so the sound stays in the background.</p>
      <h3>What if I fall asleep?</h3>
      <p>It happens, especially if you are tired or lying down. Sitting upright and meditating earlier in the day usually helps.</p>
      <h3>How often should I practice?</h3>
      <p>Regularity tends to matter more than length. Ten minutes most days is a good goal; if that feels like a lot, start with five.</p>

      <h2>Building a habit</h2>
      <ul class="plain">
        <li><strong>Attach it to something you already do,</strong> such as after your morning coffee or before you open your laptop.</li>
        <li><strong>Use the same place</strong> each time, so sitting there becomes a cue.</li>
        <li><strong>Be kind about missed days.</strong> Simply start again the next day.</li>
      </ul>

      <h2>Using MomentLogix for meditation</h2>
      <p>The <strong>Meditation</strong> mode defaults to 10 minutes with a soft singing-bowl bell. You can add a start bell, interval bells (for example every 2 minutes, as a reminder to return to the breath), and a background tone or soft rain that fades out gently before the end.</p>
      <p><a class="cta" href="./?mode=meditation">Start a 10-minute meditation</a></p>
      <p class="note">This guide describes a general relaxation and attention practice. It is not medical or psychological advice. If you have concerns about your health, please talk to a qualified professional.</p>
''')

# ---------------------------------------------------------------- Wind down
GUIDES.append(('evening-wind-down-routine.html', 'Building an evening wind-down routine', 'Simple steps to close the day and shift into a slower pace.'))
pages['evening-wind-down-routine.html'] = page('evening-wind-down-routine.html', 'winddown',
  'Building an Evening Wind-Down Routine',
  'Practical ideas for a calm evening wind-down routine: when to start, what to include, and how to use a timer so the end of the day feels unhurried.',
  'Building an evening wind-down routine',
  'A wind-down routine is a short, repeatable set of things you do at the end of the day to move from “busy” to “done”. It does not need to be elaborate — what matters is that it is calm and consistent.',
  '''
      <h2>Why have a routine at all?</h2>
      <p>Evenings easily blur into more of the day: one more email, one more episode, one more scroll. A routine draws a gentle line under the day. Doing the same few things in the same order each night becomes a cue on its own — when you start them, you know the day is finishing.</p>

      <h2>When to start</h2>
      <p>Many people like to begin 20–60 minutes before they plan to go to bed. Pick a start time you can keep on most nights, including weekends if possible. Setting a reminder or an alarm for the <em>start</em> of your wind-down (rather than for bedtime) makes it much easier to actually begin.</p>

      <h2>Ideas to include</h2>
      <p>Choose three or four that appeal to you — not all of them.</p>
      <h3>Close the day</h3>
      <ul class="plain">
        <li><strong>Write tomorrow’s top three tasks</strong> on paper, so they are out of your head.</li>
        <li><strong>Tidy one small thing:</strong> clear the desk, load the dishwasher, lay out tomorrow’s clothes.</li>
      </ul>
      <h3>Change the environment</h3>
      <ul class="plain">
        <li><strong>Lower the lights</strong> and switch to lamps or warmer bulbs.</li>
        <li><strong>Put screens away,</strong> or at least switch off notifications and move the phone out of reach.</li>
        <li><strong>Make the room comfortable:</strong> a little cooler, quieter, and uncluttered.</li>
      </ul>
      <h3>Slow, unhurried activities</h3>
      <ul class="plain">
        <li>Read a paper book or magazine.</li>
        <li>Gentle stretching.</li>
        <li>A warm shower or bath.</li>
        <li>A few lines of journaling — what went well today, or one thing you are grateful for.</li>
        <li>Listening to soft, steady sound such as rain or a quiet creek.</li>
      </ul>

      <h2>A sample 20-minute wind-down</h2>
      <ol class="steps">
        <li><strong>Minutes 0–5:</strong> write tomorrow’s list and put your phone on charge in another room.</li>
        <li><strong>Minutes 5–10:</strong> dim the lights and do a few gentle stretches.</li>
        <li><strong>Minutes 10–20:</strong> read or simply sit with soft background sound as it fades away.</li>
      </ol>

      <h2>Common obstacles, and what to try</h2>
      <h3>“I keep picking my phone back up.”</h3>
      <p>Make it inconvenient: charge it in another room, or across the room from where you sit. If you use it as an alarm, a simple alarm clock removes the reason to keep it nearby.</p>
      <h3>“My mind is still racing about work.”</h3>
      <p>Give the thoughts somewhere to go. Writing a short list of open loops — even a few words each — makes it easier to set them down until the morning.</p>
      <h3>“I don’t have time for a routine.”</h3>
      <p>Even five minutes counts. Dim the lights, write tomorrow’s first task, and sit quietly with soft sound until the timer ends. You can build from there on calmer evenings.</p>
      <h3>“Evenings are different every day.”</h3>
      <p>Keep a “minimum version” of the routine — two steps you can do anywhere, such as dimming the lights and reading a few pages — for nights that do not go to plan.</p>

      <h2>Making it stick</h2>
      <ul class="plain">
        <li><strong>Start small.</strong> Ten minutes you actually do beats an hour you skip.</li>
        <li><strong>Keep the order the same.</strong> Repetition is what turns it into a cue.</li>
        <li><strong>Don’t aim for perfect.</strong> If a night goes off-plan, pick it up again tomorrow.</li>
      </ul>

      <h2>Using MomentLogix to wind down</h2>
      <p>The <strong>Wind Down</strong> mode runs for 20 minutes by default with soft rain. The background sound fades out slowly over the last few minutes (you can choose 1, 3, 5 or 10 minutes), so the session ends quietly rather than with an abrupt stop. Try the <em>Forest creek</em> sound for a calm, natural background.</p>
      <p><a class="cta" href="./?mode=winddown">Start a wind-down session</a></p>
      <p class="note">These are general lifestyle suggestions, not medical advice. If you have ongoing difficulty sleeping, consider speaking to a healthcare professional.</p>
''')

# ---------------------------------------------------------------- Sound guide
GUIDES.append(('noise-colors-explained.html', 'White, pink, brown and green noise explained', 'What the colors of noise mean, and how to pick a background sound.'))
pages['noise-colors-explained.html'] = page('noise-colors-explained.html', 'focus',
  'White, Pink, Brown and Green Noise Explained',
  'What white, pink, brown and green noise are, how they differ, and how to choose a background sound for focus, meditation or winding down.',
  'White, pink, brown and green noise explained',
  'Noise “colors” describe how a sound’s energy is spread across low and high pitches. Each one has a different character, and the best choice is simply the one you find easiest to ignore.',
  '''
      <h2>A quick bit of background</h2>
      <p>Every sound is made of many frequencies at once, from low rumbles to high hisses. A noise color describes the <em>balance</em> between them. The names borrow loosely from light: just as white light contains all visible colors, white noise contains all audible frequencies.</p>

      <h2>White noise</h2>
      <p>White noise has equal energy at every frequency. Because our ears are particularly sensitive to higher frequencies, it sounds bright and hissy — like radio static or a fan on a high setting. It is very good at covering up other sounds, but some people find it a little sharp for long listening.</p>

      <h2>Pink noise</h2>
      <p>Pink noise has equal energy in each octave, which means the energy falls gradually as pitch rises. The result sounds more balanced and natural than white noise — closer to steady rainfall or wind through trees. You can choose <em>Pink noise</em> on its own in MomentLogix, and it is also part of the rain and creek sounds.</p>

      <h2>Brown noise</h2>
      <p>Brown noise (sometimes called red noise) drops off more steeply towards the high end, so it is dominated by low frequencies. It sounds deep and soft — like a distant waterfall, heavy surf, or the rumble inside an airplane cabin. Many people prefer it for long periods because there is very little hiss. The name comes from Brownian motion, the random movement used to generate it, not from the color.</p>

      <h2>Green noise</h2>
      <p>Green noise is not a formal scientific term, but it is widely used to mean noise focused on the middle of the audible range, roughly around 500 Hz. It sits between the brightness of white noise and the depth of brown noise, and is often described as sounding like a steady natural ambience. MomentLogix’s green noise is filtered pink noise centered in that middle range.</p>

      <h2>Natural sounds</h2>
      <p>Rain, ocean waves and running water are, in effect, naturally colored noise with gentle variation added. That variation can make them more pleasant to listen to than pure noise. The <em>Forest creek</em> sound combines a babbling creek with occasional, quiet birdsong; the birds are placed at random, so there is no repeating pattern to notice.</p>

      <h2>What about 432 Hz, 528 Hz and 963 Hz tones?</h2>
      <p>These are steady musical tones rather than noise. Various claims are made online about special effects of these particular frequencies; those claims are not established by scientific evidence, and MomentLogix makes no such claims. We include them simply because some people enjoy a soft, steady tone as a background for meditation.</p>

      <h2>How to choose</h2>
      <table>
        <thead><tr><th scope="col">If you want…</th><th scope="col">Try</th></tr></thead>
        <tbody>
          <tr><td>To cover chatty or unpredictable noise around you</td><td>White or pink noise, or rain</td></tr>
          <tr><td>Something deep and soft for long sessions</td><td>Brown noise or ocean waves</td></tr>
          <tr><td>A balanced, neutral background</td><td>Green noise or soft rain</td></tr>
          <tr><td>A natural, outdoors feel</td><td>Forest creek</td></tr>
          <tr><td>A minimal, musical background for meditation</td><td>A soft tone, or silence</td></tr>
        </tbody>
      </table>

      <h2>Tips for listening</h2>
      <ul class="plain">
        <li><strong>Keep it quiet.</strong> A background sound works best just loud enough to soften distractions — not loud enough to notice constantly. Protect your hearing, especially with headphones.</li>
        <li><strong>Give it a few minutes.</strong> Most steady sounds fade into the background after a short while.</li>
        <li><strong>Experiment.</strong> Preferences vary a lot from person to person; use the Preview button in MomentLogix to compare sounds quickly.</li>
      </ul>
      <p>All MomentLogix sounds are generated live in your browser, so they never need to download and they loop without gaps.</p>
      <p><a class="cta" href="./">Try the sounds</a></p>
''')

def items(skip=None):
    out = []
    for slug, t, blurb in GUIDES:
        if slug == skip: continue
        out.append(f'        <li><a href="{slug}">{t}</a><span>{blurb}</span></li>')
    return '\n'.join(out)

for slug, html in pages.items():
    with open(os.path.join(SITE, slug), 'w') as f:
        f.write(html.replace('{OTHERS}', items(slug)))

# Guide list for the main page (between the markers in index.html)
idx = os.path.join(SITE, 'index.html')
s = open(idx).read()
s = re.sub(r'(<!-- guides:start -->).*?(\n\s*<!-- guides:end -->)', lambda m: m.group(1) + '\n' + items() + m.group(2), s, flags=re.S)
open(idx, 'w').write(s)

# sitemap
urls = ['', 'pomodoro-technique.html', 'meditation-for-beginners.html', 'evening-wind-down-routine.html', 'noise-colors-explained.html', 'privacy.html']
with open(os.path.join(SITE, 'sitemap.xml'), 'w') as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for u in urls:
        f.write(f'  <url><loc>https://momentlogix.com/{u}</loc><lastmod>2026-12-06</lastmod></url>\n')
    f.write('</urlset>\n')
print('built', len(pages), 'guides')

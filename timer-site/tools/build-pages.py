#!/usr/bin/env python3
"""Builds the guide pages and the info pages (guides hub, about, FAQ, how it works)
in site/ from the content below. The output is plain static HTML (committed), so the
site itself still has no build step. Re-run after editing:  python3 tools/build-pages.py

To add a guide: copy one of the guide blocks below, give it a new slug, category and
dates (ISO yyyy-mm-dd), and re-run. It is added to the guides hub, the related lists,
the home page (if among the newest) and the sitemap automatically.
"""
import os, re, json, datetime
SITE = os.path.join(os.path.dirname(__file__), '..', 'site')
MARK = open(os.path.join(SITE, 'assets', 'favicon.svg')).read()
MARK = re.search(r'<g color="[^"]+">(.*)</g>', MARK).group(1)
EMAIL = 'info@CapriceLogix.com'
THEME = {'focus': '#0a1830', 'meditation': '#3a1c4c', 'winddown': '#13291f'}
CATEGORIES = [  # (id, heading, intro)
    ('focus', 'Focus & productivity', 'Timers, routines and techniques for getting focused work done.'),
    ('calm', 'Meditation & breathing', 'Short, simple practices for a calmer mind.'),
    ('evening', 'Rest & evenings', 'Ways to close the day and slow down.'),
    ('sound', 'Sound', 'Choosing and using background sound.'),
]
SITE_PAGES = {}  # slug -> page data, rendered at the end

# GUIDES entries: (slug, title, blurb, category, published, updated)
GUIDES = []

def nice(iso):
    d = datetime.date.fromisoformat(iso)
    return f'{d.day} {d.strftime("%B %Y")}'

def page(slug, mode, title, desc, h1, lede, body):
    """Registers a guide; it is rendered once every guide is known."""
    SITE_PAGES[slug] = dict(kind='guide', mode=mode, title=title, desc=desc, h1=h1, lede=lede, body=body)

def info_page(slug, mode, title, desc, h1, lede, body, lastmod, schema=None, aside=True):
    SITE_PAGES[slug] = dict(kind='info', mode=mode, title=title, desc=desc, h1=h1, lede=lede, body=body, lastmod=lastmod, schema=schema, aside=aside)

def guide_aside(heading, guides):
    return f'''    <aside class="info-card" aria-labelledby="more-h">
      <h2 id="more-h" style="margin-top:0">{heading}</h2>
      <ul class="guide-list">
{items(guides)}
      </ul>
      <p style="margin:14px 0 0"><a href="guides.html">See all guides →</a></p>
    </aside>
'''

def render(slug, d):
    url = 'https://momentlogix.com/' + slug
    meta = next((g for g in GUIDES if g[0] == slug), None)
    byline, schema, aside_html = '', d.get('schema'), ''
    if d['kind'] == 'guide':
        _, _, _, cat, pub, upd = meta
        catname = dict((c[0], c[1]) for c in CATEGORIES)[cat]
        dates = f'Published <time datetime="{pub}">{nice(pub)}</time>'
        if upd != pub:
            dates += f' · Updated <time datetime="{upd}">{nice(upd)}</time>'
        byline = f'      <p class="byline">By the MomentLogix team · {dates} · <a href="guides.html#{cat}">{catname}</a></p>\n'
        schema = {"@context": "https://schema.org", "@type": "Article", "headline": d['h1'], "description": d['desc'],
                  "datePublished": pub, "dateModified": upd, "mainEntityOfPage": url,
                  "image": "https://momentlogix.com/assets/og-image.jpg",
                  "author": {"@type": "Organization", "name": "MomentLogix team", "url": "https://momentlogix.com/about.html"},
                  "publisher": {"@type": "Organization", "name": "Caprice Logix", "logo": {"@type": "ImageObject", "url": "https://momentlogix.com/assets/apple-touch-icon.png"}}}
        related = [g for g in GUIDES if g[0] != slug and g[3] == cat] + [g for g in newest() if g[0] != slug and g[3] != cat]
        aside_html = guide_aside('Related guides', related[:4])
    elif d.get('aside'):
        aside_html = guide_aside('Popular guides', newest()[:4])
    ld = f'\n  <script type="application/ld+json">{json.dumps(schema, ensure_ascii=False)}</script>' if schema else ''
    lastmod = meta[5] if meta else d['lastmod']
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{d['title']} — MomentLogix</title>
  <meta name="description" content="{d['desc']}">
  <link rel="canonical" href="{url}">
  <meta name="theme-color" content="{THEME[d['mode']]}">
  <meta name="color-scheme" content="dark">
  <link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
  <meta property="og:type" content="{'article' if d['kind'] == 'guide' else 'website'}">
  <meta property="og:site_name" content="MomentLogix">
  <meta property="og:title" content="{d['title']}">
  <meta property="og:description" content="{d['desc']}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="https://momentlogix.com/assets/og-image.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="preload" href="fonts/outfit-variable.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="css/styles.css">
  <!-- Google AdSense (publisher ca-pub-9316402811220333). See privacy.html. -->
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9316402811220333" crossorigin="anonymous"></script>{ld}
</head>
<body data-mode="{d['mode']}">
  <div class="scenes" aria-hidden="true"><div class="scene scene-{d['mode']}"></div></div>
  <header class="topbar">
    <a class="brand" href="./" aria-label="MomentLogix home">
      <svg class="icon brand-mark" viewBox="0 0 100 100" aria-hidden="true">{MARK}</svg>
      <span class="brand-name">MomentLogix</span>
    </a>
    <nav class="top-links" aria-label="Site">
      <a href="guides.html">Guides</a>
      <a class="ghost-btn" href="./">Open timer</a>
    </nav>
  </header>

  <main class="doc">
    <article>
      <h1>{d['h1']}</h1>
{byline}      <p class="lede">{d['lede']}</p>
{d['body']}
    </article>
{aside_html}  </main>
{FOOTER.replace('{lastmod}', nice(lastmod))}
</body>
</html>
'''

FOOTER = '''  <footer class="doc-footer">
    <p><a href="./">Timer</a> · <a href="guides.html">Guides</a> · <a href="how-it-works.html">How it works</a> · <a href="faq.html">FAQ</a> · <a href="about.html">About</a> · <a href="privacy.html">Privacy</a> · <a href="about.html#contact">Contact</a></p>
    <p class="fine">© 2026 MomentLogix, a Caprice Logix project · Last updated {lastmod}</p>
  </footer>'''


# ---------------------------------------------------------------- Pomodoro
GUIDES.append(('pomodoro-technique.html', 'How to use the Pomodoro technique', 'Work in focused 25-minute blocks with short breaks in between.', 'focus', '2026-12-06', '2026-12-06'))
page('pomodoro-technique.html', 'focus',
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
GUIDES.append(('meditation-for-beginners.html', 'A beginner’s guide to a 10-minute meditation', 'A simple breath-focused practice you can start today.', 'calm', '2026-12-06', '2026-12-06'))
page('meditation-for-beginners.html', 'meditation',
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
GUIDES.append(('evening-wind-down-routine.html', 'Building an evening wind-down routine', 'Simple steps to close the day and shift into a slower pace.', 'evening', '2026-12-06', '2026-12-13'))
page('evening-wind-down-routine.html', 'winddown',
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
GUIDES.append(('noise-colors-explained.html', 'White, pink, brown and green noise explained', 'What the colors of noise mean, and how to pick a background sound.', 'sound', '2026-12-06', '2026-12-13'))
page('noise-colors-explained.html', 'focus',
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


# ---------------------------------------------------------------- NEW GUIDES BELOW

# ---------------------------------------------------------------- Focus methods compared
GUIDES.append(('focus-methods-compared.html', 'Pomodoro vs. 52/17 vs. 90-minute focus blocks', 'Three popular ways to split work and breaks, and how to choose between them.', 'focus', '2026-12-28', '2026-12-28'))
page('focus-methods-compared.html', 'focus',
  'Pomodoro vs. 52/17 vs. 90-Minute Focus Blocks',
  'Compare three popular work-and-break rhythms (Pomodoro, 52/17 and 90-minute blocks) with practical advice on choosing one and setting it up in a timer.',
  'Pomodoro vs. 52/17 vs. 90-minute focus blocks',
  'There is no single “right” length for a focus session. Three rhythms come up again and again — short Pomodoros, the 52/17 split, and longer 90-minute blocks. Here is how they differ, who each one tends to suit, and how to try them.',
  '''
      <h2>The short version</h2>
      <table>
        <thead><tr><th scope="col">Method</th><th scope="col">Work</th><th scope="col">Break</th><th scope="col">Often suits</th></tr></thead>
        <tbody>
          <tr><td>Pomodoro</td><td>25 min</td><td>5 min (15–30 after four)</td><td>Getting started, busy days, tasks you have been avoiding</td></tr>
          <tr><td>52/17</td><td>52 min</td><td>17 min</td><td>Steady desk work with natural pauses</td></tr>
          <tr><td>90-minute blocks</td><td>75–90 min</td><td>15–30 min</td><td>Writing, coding, design and other deep work</td></tr>
        </tbody>
      </table>

      <h2>Pomodoro: 25 minutes on, 5 off</h2>
      <p>The Pomodoro technique, developed by Francesco Cirillo, uses 25-minute sessions with a 5-minute break after each and a longer break after every fourth. Its biggest strength is how easy it makes <em>starting</em>: committing to 25 minutes feels manageable even on a day when the task in front of you does not.</p>
      <p><strong>Watch out for:</strong> on work that takes a while to “load into your head”, the timer can ring just as you hit your stride. If that happens often, it is a sign to try a longer rhythm. Our <a href="pomodoro-technique.html">full Pomodoro guide</a> covers the method in detail.</p>

      <h2>52/17: longer focus, generous breaks</h2>
      <p>The 52/17 rhythm became popular after the time-tracking company DeskTime published an analysis in 2014 suggesting that its most productive users tended to work for about 52 minutes and then take about 17 minutes off. It was an observation about one group of software users rather than a scientific rule, but many people like the shape of it: long enough to make real progress, with a break long enough to properly step away.</p>
      <p><strong>Watch out for:</strong> a 17-minute break can quietly become 40 minutes if it turns into scrolling. Plan something specific for the break — a short walk, making a drink, tidying your desk.</p>

      <h2>90-minute blocks: room for deep work</h2>
      <p>Longer blocks of around 75–90 minutes are popular with writers, programmers and designers, whose work involves holding a lot of context in mind. The idea is often linked to research on “deliberate practice”, in which highly skilled musicians tended to practice in sessions of no more than about 90 minutes, separated by rest.</p>
      <p><strong>Watch out for:</strong> 90 minutes is a long time to sit still. Keep water nearby, and if your attention keeps drifting after an hour, that is useful information — shorten the block rather than forcing it.</p>

      <h2>How to choose</h2>
      <ul class="plain">
        <li><strong>If starting is the hard part,</strong> use Pomodoro. Low commitment, frequent rewards.</li>
        <li><strong>If you lose momentum when the bell rings,</strong> move up to 45–52 minutes.</li>
        <li><strong>If your best work happens after the first half hour,</strong> try 75–90-minute blocks for your most important task of the day.</li>
        <li><strong>If your day is full of meetings,</strong> fit sessions to the gaps you actually have. A 30-minute gap holds one Pomodoro nicely.</li>
      </ul>
      <p>You do not have to pick one forever. Many people use a long block in the morning for their hardest task and Pomodoros in the afternoon for email and admin.</p>

      <h2>Run a one-week experiment</h2>
      <ol class="steps">
        <li>Spend two days on each rhythm, using it for similar kinds of work.</li>
        <li>At the end of each day, jot down two things: roughly how much you got done, and how tired or fresh you felt.</li>
        <li>On the last day, use whichever felt best — and adjust the numbers by five or ten minutes if it was close.</li>
      </ol>

      <h2>Setting each one up in MomentLogix</h2>
      <p>Open the <strong>Focus</strong> mode and choose <em>Customize session</em>:</p>
      <ul class="plain">
        <li><strong>Pomodoro:</strong> the defaults — 25-minute focus, 5-minute short break, 15-minute long break every 4 sessions.</li>
        <li><strong>52/17:</strong> set focus to 52 and the short break to 17. A long break is less important here; you can set “long break every” to 8 so it rarely comes up.</li>
        <li><strong>90-minute blocks:</strong> set focus to 90 and the short break to 20.</li>
      </ul>
      <p>Save each one as a <strong>preset</strong> and it appears as a one-tap chip under the tabs, so switching rhythms takes a second.</p>
      <p><a class="cta" href="./?mode=focus">Open the Focus timer</a></p>
''')

# ---------------------------------------------------------------- Studying
GUIDES.append(('study-with-a-timer.html', 'How to study with a timer', 'A simple, repeatable study system built around timed sessions.', 'focus', '2026-12-28', '2026-12-28'))
page('study-with-a-timer.html', 'focus',
  'How to Study With a Timer: A Practical System for Students',
  'A practical study system for students built around timed sessions: planning, active recall, breaks and review, with ready-made timer settings.',
  'How to study with a timer',
  'A timer will not do your studying for you, but it can turn a vague evening of “revision” into a clear plan with a start, an end, and visible progress. Here is a simple system you can use for any subject.',
  '''
      <h2>Why a timer helps with studying</h2>
      <p>Studying usually fails in one of two ways: it never really starts, or it drifts into something that feels like work but is not — rereading the same page, rewriting notes neatly, checking messages “quickly”. A timer gives each session a single purpose and a finish line, which makes both problems easier to notice and fix.</p>

      <h2>Step 1: Plan in sessions, not hours</h2>
      <p>Before you start, write a short list of what you want to cover, and estimate each item in sessions. “Chapter 4 practice questions — 2 sessions” is a more realistic plan than “study biology for three hours”. If you finish early, great; if an item takes longer, you will learn to estimate better next time.</p>

      <h2>Step 2: Give every session one job</h2>
      <p>Decide what a session is <em>for</em> before the timer starts. Good session jobs are concrete and active:</p>
      <ul class="plain">
        <li>Answer ten practice questions without looking at notes.</li>
        <li>Explain one topic out loud, or on paper, as if teaching it.</li>
        <li>Make flashcards for one lecture, then test yourself on them.</li>
        <li>Do one past exam question under timed conditions.</li>
      </ul>
      <p>Notice what is missing: passive rereading. Many students find that testing themselves — trying to recall information before checking — makes study time feel harder but more productive.</p>

      <h2>Step 3: Use breaks to reset, not to scroll</h2>
      <p>Breaks are part of the system, not a reward to skip. Stand up, stretch, refill your water, or look out of a window. Short-form video and social media tend to make it harder to come back, so try keeping your phone in another room and checking it only on the long break.</p>

      <h2>Step 4: Review at the end</h2>
      <p>Finish each study block with a short session (5–10 minutes) to look back at your list. What did you finish? What was harder than expected? What needs another session tomorrow? This small habit keeps your plan honest and makes the next day easy to start.</p>

      <h2>Suggested timer settings</h2>
      <table>
        <thead><tr><th scope="col">Situation</th><th scope="col">Focus</th><th scope="col">Break</th></tr></thead>
        <tbody>
          <tr><td>Getting started, or a subject you dislike</td><td>15–25 min</td><td>5 min</td></tr>
          <tr><td>Normal revision</td><td>25–40 min</td><td>5–8 min</td></tr>
          <tr><td>Practice exams and long problems</td><td>Match the real exam section</td><td>10–15 min</td></tr>
        </tbody>
      </table>

      <h2>Studying with background sound</h2>
      <p>Some people study best in silence; others find a steady, featureless background helps cover distracting noise in a shared house or library. If you try sound, choose something without words or melody — <em>Rain</em>, <em>Brown noise</em> or <em>Pink noise</em> are good starting points — and keep the volume low. Our <a href="noise-colors-explained.html">guide to noise colors</a> explains the differences.</p>

      <h2>Common problems</h2>
      <h3>“I keep checking my phone.”</h3>
      <p>Put it out of reach for the length of a session, or use your phone’s focus mode. Knowing a break is at most 25 minutes away makes this much easier.</p>
      <h3>“I study for hours but don’t remember much.”</h3>
      <p>Swap some reading sessions for self-testing sessions, and spread a topic over several days rather than one long sitting.</p>
      <h3>“I can’t focus for 25 minutes.”</h3>
      <p>Start with 10 or 15 minutes and add five minutes each week. Consistency matters more than length.</p>

      <h2>Using MomentLogix for study sessions</h2>
      <p>The <strong>Focus</strong> mode runs Pomodoro-style sessions with automatic breaks by default. Use <em>Customize session</em> to set your own lengths and save presets such as “Revision 30/5” or “Mock exam 60”. The timer keeps accurate time even if you switch tabs, and a running session survives a page reload.</p>
      <p><a class="cta" href="./?mode=focus">Start a study session</a></p>
''')

# ---------------------------------------------------------------- Working from home
GUIDES.append(('work-from-home-focus.html', 'Working from home: focus routines that stick', 'Practical routines for starting, structuring and ending a remote workday.', 'focus', '2026-12-28', '2026-12-28'))
page('work-from-home-focus.html', 'focus',
  'Working From Home: Focus Routines That Stick',
  'Practical focus routines for remote work: how to start the day, structure deep-work blocks, handle interruptions at home and end the workday cleanly.',
  'Working from home: focus routines that stick',
  'Working from home removes the commute and the office chatter, but it also removes the structure that used to tell you when work starts, when to take a break and when the day is over. A few simple routines can put that structure back.',
  '''
      <h2>Start with a “commute”</h2>
      <p>An office commute, for all its faults, marks a clear line between home and work. At home, many people roll out of bed and straight into email, which makes the whole day feel reactive. Try a short replacement ritual instead: a walk around the block, making coffee away from your desk, or ten minutes of reading. What matters is doing the same thing each day before you sit down.</p>

      <h2>Plan the day in the first ten minutes</h2>
      <p>Before opening your inbox, write down the one or two tasks that would make today a success. Then block time for them — ideally early, before meetings and messages pile up. A simple rule many remote workers like: <em>first focus block before first email</em>.</p>

      <h2>Structure the day in blocks</h2>
      <p>Instead of an endless to-do list, think of the day as a series of blocks:</p>
      <ul class="plain">
        <li><strong>Deep-work blocks</strong> (45–90 minutes) for your most important task. Notifications off, door closed if you have one.</li>
        <li><strong>Shallow-work blocks</strong> (25–30 minutes) for email, messages and admin — batch them rather than answering all day.</li>
        <li><strong>Real breaks</strong> between blocks: stand up, step outside, eat away from the screen.</li>
      </ul>
      <p>If you are not sure how long your blocks should be, our comparison of <a href="focus-methods-compared.html">Pomodoro, 52/17 and 90-minute blocks</a> can help you choose.</p>

      <h2>Handle interruptions at home</h2>
      <h3>Household and family</h3>
      <p>A visible signal helps: headphones on, a closed door, or a simple sign meaning “in a focus block until 11:00”. Agreeing on this in advance with the people you live with works better than explaining it each time.</p>
      <h3>Chores calling for attention</h3>
      <p>Write the chore on a list and leave it for a break. Short chores can actually make good break activities — putting the laundry on is a better reset than scrolling.</p>
      <h3>Messages and notifications</h3>
      <p>Set your chat status to show when you are focusing, and check messages at the end of each block rather than the moment they arrive. Most things can wait 45 minutes.</p>

      <h2>Make your workspace work for you</h2>
      <ul class="plain">
        <li><strong>Keep work in one place</strong> if you can, even if it is just one end of the kitchen table. It helps your brain associate that spot with focus.</li>
        <li><strong>Use sound to shape the space.</strong> A steady background such as rain, brown noise or a quiet creek can mask household noise and signal “work mode”.</li>
        <li><strong>Prepare the next session at the end of each one.</strong> Leave a note about exactly where to pick up, so restarting is easy.</li>
      </ul>

      <h2>End the day on purpose</h2>
      <p>Without a commute home, work easily leaks into the evening. Close the day with a short shutdown routine: review what you finished, write tomorrow’s top task, close every work tab, and say (out loud, if it helps) “done for today”. Then do something that clearly is not work. If you find evenings hard to switch off, our <a href="evening-wind-down-routine.html">wind-down routine guide</a> has more ideas.</p>

      <h2>A sample remote workday</h2>
      <table>
        <thead><tr><th scope="col">Time</th><th scope="col">Block</th></tr></thead>
        <tbody>
          <tr><td>8:45</td><td>“Commute”: short walk, then plan the day</td></tr>
          <tr><td>9:00–10:30</td><td>Deep-work block on the most important task</td></tr>
          <tr><td>10:30–11:00</td><td>Break, then messages and email</td></tr>
          <tr><td>11:00–12:30</td><td>Meetings or a second focus block</td></tr>
          <tr><td>13:30–16:30</td><td>Pomodoro sessions for smaller tasks, with breaks</td></tr>
          <tr><td>16:30–17:00</td><td>Shallow work, then shutdown routine</td></tr>
        </tbody>
      </table>

      <h2>Using MomentLogix while working from home</h2>
      <p>Use <strong>Focus</strong> mode for your blocks, with presets for different lengths — for example “Deep work 90” and “Admin 25”. Turn on <em>Keep screen awake</em> in Customize session if your laptop tends to sleep during long blocks, and pick a background sound that helps cover household noise.</p>
      <p><a class="cta" href="./?mode=focus">Start a focus block</a></p>
''')

# ---------------------------------------------------------------- Breathing break
GUIDES.append(('desk-breathing-break.html', 'A 5-minute breathing break you can take at your desk', 'A short, simple pause between tasks, with no special equipment.', 'calm', '2026-12-28', '2026-12-28'))
page('desk-breathing-break.html', 'meditation',
  'A 5-Minute Breathing Break You Can Take at Your Desk',
  'A simple five-minute breathing break you can take at your desk between tasks: step-by-step instructions, variations and tips for making it a habit.',
  'A 5-minute breathing break you can take at your desk',
  'Between meetings, after a long focus session, or when a task has left you feeling scattered, a five-minute pause can help you reset before the next thing. This one needs no equipment and no special place — just a chair and a timer.',
  '''
      <h2>When to use it</h2>
      <ul class="plain">
        <li>As the break between two focus sessions.</li>
        <li>Before a meeting or a phone call, to arrive feeling settled.</li>
        <li>When you notice you have been switching between tabs without getting anywhere.</li>
        <li>At the end of the workday, as part of switching off.</li>
      </ul>

      <h2>The 5-minute practice</h2>
      <ol class="steps">
        <li><strong>Set up (30 seconds).</strong> Sit back in your chair with both feet on the floor. Rest your hands in your lap. Close your eyes, or lower your gaze to the desk.</li>
        <li><strong>Notice (1 minute).</strong> Without changing anything, notice your breathing. Where do you feel it — the nose, the chest, the belly? Notice the contact of your feet with the floor and your back against the chair.</li>
        <li><strong>Slow, even breaths (2½ minutes).</strong> Breathe in gently through your nose for a count of four, and out for a count of four to six. Keep it comfortable — the aim is smooth and unhurried, not deep or forced.</li>
        <li><strong>Let go of counting (1 minute).</strong> Return to natural breathing. If your mind wanders to your to-do list, that is normal; simply come back to the next breath.</li>
        <li><strong>Return (a few breaths).</strong> When the bell rings, open your eyes, look around the room, and decide on the single next thing you will do.</li>
      </ol>
      <p>If at any point you feel lightheaded or uncomfortable, stop counting and breathe normally.</p>

      <h2>Variations</h2>
      <h3>Box breathing</h3>
      <p>Breathe in for four counts, hold gently for four, breathe out for four, and pause for four, tracing the sides of an imaginary square. Some people find the structure helps when their mind is busy. Skip the holds if they feel uncomfortable.</p>
      <h3>Counting breaths</h3>
      <p>Count each out-breath from one to ten, then start again at one. If you lose count, start again without judgment — losing count is part of it.</p>
      <h3>Eyes-open version</h3>
      <p>In a shared office, keep your eyes open and rest them on something still, such as a plant or the edge of your desk. Nobody needs to know you are taking a breathing break.</p>

      <h2>Make it a habit</h2>
      <ul class="plain">
        <li><strong>Link it to an existing moment:</strong> after lunch, before your first meeting, or as the first break of each focus cycle.</li>
        <li><strong>Keep it short:</strong> five minutes is enough. A practice you actually do beats a longer one you skip.</li>
        <li><strong>Notice the effect:</strong> after a week, ask yourself whether the time after the break feels any different. Keep what works for you.</li>
      </ul>

      <h2>Want to go further?</h2>
      <p>If you enjoy this, try a slightly longer sit with our <a href="meditation-for-beginners.html">beginner’s guide to a 10-minute meditation</a>.</p>

      <h2>Using MomentLogix for a breathing break</h2>
      <p>Open <strong>Meditation</strong> mode and set the duration to 5 minutes in <em>Customize session</em> (save it as a preset, such as “Desk break 5”). Choose a soft sound or silence, and a gentle singing-bowl bell. An interval bell every minute can help mark the steps above.</p>
      <p><a class="cta" href="./?mode=meditation">Take a 5-minute break</a></p>
      <p class="note">This is a general relaxation exercise, not medical or psychological advice. If you have a medical condition that affects your breathing, or concerns about your health, please talk to a qualified professional.</p>
''')

# ---------------------------------------------------------------- About
info_page('about.html', 'focus', 'About MomentLogix',
  'About MomentLogix: a free, calm timer for focus, meditation and winding down, made by the Caprice Logix team. Our principles, what we build and how to contact us.',
  'About MomentLogix',
  'MomentLogix is a free, calm timer for focused work, meditation and winding down in the evening. It is made by a small team at Caprice Logix.',
  f'''
      <h2>Why we built it</h2>
      <p>We wanted a timer we would actually enjoy using every day. Many free timer sites are cluttered, ask you to sign up before you can start, or loop the same few seconds of sound until it becomes impossible to ignore. Others are beautiful but hide the basics behind a subscription.</p>
      <p>So we set out to build something different: a timer that opens instantly, looks calm, sounds natural, keeps accurate time, and respects your attention and your privacy. Something you can leave running in a browser tab for an afternoon of work, or open on your phone for ten quiet minutes before bed.</p>

      <h2>What we believe</h2>
      <ul class="plain">
        <li><strong>Simple first.</strong> Press Start and it works. Everything else — custom durations, presets, sounds and bells — is there when you want it, out of the way when you don’t.</li>
        <li><strong>Calm by design.</strong> Gentle colors, artwork made for each mode, soft bells, and sounds that fade out instead of stopping abruptly.</li>
        <li><strong>Private by default.</strong> No accounts. Your settings are saved only in your own browser and are never sent to us. Our <a href="privacy.html">privacy page</a> explains exactly what is stored.</li>
        <li><strong>Honest.</strong> We don’t make health claims. Our guides share practical techniques and are clear about what is and isn’t known.</li>
        <li><strong>Free for everyone.</strong> MomentLogix is supported by unobtrusive advertising, kept away from the timer controls, so the timer itself stays free.</li>
      </ul>

      <h2>What MomentLogix includes</h2>
      <ul class="plain">
        <li><strong>Three modes:</strong> Focus (Pomodoro-style sessions with automatic short and long breaks), Meditation (with start and interval bells) and Wind Down (with a gradual fade at the end).</li>
        <li><strong>Natural background sounds</strong> generated live in your browser — rain, ocean waves, a forest creek with birdsong, white, pink, green and brown noise, and soft tones — with no audible loops.</li>
        <li><strong>Accurate timing</strong> that keeps working when you switch tabs or your phone sleeps, and sessions that survive a page reload.</li>
        <li><strong>Guides</strong> written by our team on focus, meditation, evening routines and sound. <a href="guides.html">Browse all guides</a>.</li>
      </ul>
      <p>Curious about the details? Read <a href="how-it-works.html">how MomentLogix works</a> or our <a href="faq.html">frequently asked questions</a>.</p>

      <h2>Who we are</h2>
      <p>MomentLogix is made and run by <strong>Caprice Logix</strong>, a small independent team that builds simple, useful web tools. We design, write and maintain everything on this site ourselves, from the timer and its sounds to the guides, and we keep improving it based on feedback from the people who use it.</p>

      <h2 id="contact">Contact us</h2>
      <p>We read every message. Questions, feedback, bug reports, ideas for new sounds or guide topics are all welcome:</p>
      <p><a class="cta" href="mailto:{EMAIL}">Email {EMAIL}</a></p>
''', '2026-12-28')

# ---------------------------------------------------------------- How it works
info_page('how-it-works.html', 'winddown', 'How MomentLogix Works',
  'How the MomentLogix timer works: timestamp-based timing that stays accurate in background tabs, sounds generated live in your browser, and settings stored only on your device.',
  'How MomentLogix works',
  'MomentLogix looks simple, but a few careful design choices make it reliable enough to trust with a long focus session or a quiet meditation. Here is what happens behind the scenes.',
  '''
      <h2>Timing that doesn’t drift</h2>
      <p>Many web timers count down by subtracting one second every second. That sounds reasonable, but browsers deliberately slow down pages in background tabs to save battery, and phones pause pages entirely when the screen locks. A timer that counts ticks can fall minutes behind.</p>
      <p>MomentLogix works differently. When you press Start, it records the exact <em>time the session will end</em>. Everything you see is calculated from that end time and the current clock. Switch tabs, lock your phone or put your laptop to sleep, and the moment you come back the display is correct again — there is nothing to “catch up”.</p>
      <p>If several things happened while you were away — say a focus session ended, an automatic break ran and finished — MomentLogix replays them in order from their recorded times, so the Focus cycle and session count stay right.</p>

      <h2>Sessions that survive a reload</h2>
      <p>The current session — mode, phase and end time, or the remaining time if paused — is saved in your browser as it changes. If you accidentally close the tab or the browser restarts, reopening MomentLogix picks up where you left off, and tells you if a session finished while the page was closed.</p>

      <h2>Sounds made live, not played from a file</h2>
      <p>Most ambient-sound sites play short recordings on repeat, and many people notice the loop after a minute or two. MomentLogix generates its sounds in real time with your browser’s built-in audio engine (the Web Audio API):</p>
      <ul class="plain">
        <li><strong>Noise sounds</strong> (white, pink, green and brown) are created from long stretches of random signal, shaped by filters, and blended seamlessly at the loop point.</li>
        <li><strong>Rain and ocean waves</strong> layer several textures of different lengths that never line up, with slow, irregular swells.</li>
        <li><strong>Forest creek</strong> uses filters whose pitch wanders randomly — the babbling quality of moving water — with occasional quiet birdsong from random directions.</li>
        <li><strong>Bells</strong> are built from several tones, tuned and shaped to sound like a chime, a singing bowl or a soft gong.</li>
      </ul>
      <p>Because nothing is downloaded, sounds start instantly and use no extra data. At the end of every session the background sound fades out gently instead of cutting off, and Wind Down can fade over the last few minutes.</p>

      <h2>Your settings stay with you</h2>
      <p>Your preferences, presets and current session are stored in your browser’s local storage on your device. There is no account and no sign-in, and this data is never sent to our server. You can clear it at any time from the main page. See our <a href="privacy.html">privacy page</a> for full details, including how advertising on the site works.</p>

      <h2>Designed for every screen and every person</h2>
      <ul class="plain">
        <li><strong>Phones first:</strong> the Start button and sound controls fit on a phone screen without scrolling.</li>
        <li><strong>Keyboard shortcuts:</strong> <kbd>Space</kbd> start or pause, <kbd>R</kbd> reset, <kbd>1</kbd>/<kbd>2</kbd>/<kbd>3</kbd> switch modes, <kbd>M</kbd> mute, <kbd>C</kbd> customize.</li>
        <li><strong>Accessibility:</strong> visible focus outlines, screen-reader labels, color contrast that meets WCAG AA guidelines, and reduced motion if your device asks for it.</li>
        <li><strong>Keep screen awake:</strong> an optional setting that asks your browser to keep the screen on during a session, where supported.</li>
      </ul>

      <h2>Known limits</h2>
      <p>Some mobile browsers pause web audio when the screen locks or you switch apps. The countdown stays accurate, but sound and the ending bell may wait until you return. Keeping the page open with <em>Keep screen awake</em> on is the most reliable option on phones.</p>
      <p><a class="cta" href="./">Try the timer</a></p>
''', '2026-12-28')

# ---------------------------------------------------------------- FAQ
FAQ = [
  ('Is MomentLogix free?', 'Yes. MomentLogix is free to use, with no account or sign-up. The site is supported by advertising, which is kept away from the timer controls.'),
  ('Do I need to create an account?', 'No. Open the page and press Start. Your settings are saved automatically in your own browser.'),
  ('Where are my settings saved?', 'In your browser’s local storage on this device. They are never sent to our server, and they don’t sync between devices or browsers. You can clear them with “Clear saved data on this device” on the main page.'),
  ('Will the timer stay accurate if I switch tabs or lock my phone?', 'Yes. MomentLogix records when the session will end and calculates the remaining time from that, so it is correct the moment you come back. Read <a href="how-it-works.html">how it works</a> for details.'),
  ('Why didn’t I hear the bell on my phone?', 'Many mobile browsers pause web audio when the screen locks or you switch to another app. The countdown stays correct, but sound may wait until you return to the page. Keeping the page open with “Keep screen awake” turned on (in Customize session) is the most reliable option. On iPhone, also check the silent switch and Low Power Mode.'),
  ('Why doesn’t sound start until I press a button?', 'Browsers block websites from playing audio until you interact with the page. Pressing Start, Preview or Test unlocks sound for that visit.'),
  ('How do I change the session length?', 'Choose “Customize session” under the controls. You can set the duration (1–180 minutes), break lengths, sounds, bells and more for each mode.'),
  ('How do Focus breaks work?', 'By default, a 5-minute break starts automatically after each focus session, and a 15-minute long break after every fourth. In Customize session you can change the lengths, have breaks wait until you press Start, or turn them off. You can also skip a break.'),
  ('Can I save my own presets?', 'Yes. In Customize session, set the options you want and save them as a preset. Presets appear as one-tap chips under the mode tabs.'),
  ('What is the difference between white, pink, green and brown noise?', 'They spread their energy differently across low and high pitches: white is bright and hissy, pink is softer and more balanced, green is centered on the midrange, and brown is deep and rumbly. Our <a href="noise-colors-explained.html">noise colors guide</a> explains more.'),
  ('Do the 432 Hz, 528 Hz and 963 Hz tones have special effects?', 'We don’t make any such claims, and claims made elsewhere about these frequencies are not established by scientific evidence. We include them because some people enjoy a soft, steady tone during meditation.'),
  ('Does MomentLogix work offline?', 'Once the page has loaded, the timer and all sounds run in your browser, so a brief loss of connection won’t interrupt a session.'),
  ('Are there keyboard shortcuts?', 'Yes: Space to start or pause, R to reset, 1, 2 and 3 to switch modes, M to mute all sound, and C to open Customize session.'),
  ('How can I contact you or suggest a feature?', f'Email us at <a href="mailto:{EMAIL}">{EMAIL}</a>. We read every message and welcome ideas for new sounds and guides.'),
]
def strip_tags(t):
    return re.sub(r'<[^>]+>', '', t)
info_page('faq.html', 'meditation', 'Frequently Asked Questions',
  'Answers to common questions about MomentLogix: accounts, privacy, timer accuracy, sound on phones, breaks, presets, noise colors and keyboard shortcuts.',
  'Frequently asked questions',
  'Quick answers about using MomentLogix. If your question is not here, email us and we will be happy to help.',
  '\n'.join(f'      <h2>{q}</h2>\n      <p>{a}</p>' for q, a in FAQ) + '\n      <p><a class="cta" href="./">Open the timer</a></p>',
  '2026-12-28',
  schema={"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
      {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": strip_tags(a)}} for q, a in FAQ]})


def items(guides):
    return '\n'.join(f'        <li><a href="{g[0]}">{g[1]}</a><span>{g[2]}</span></li>' for g in guides)

def newest():
    return sorted(GUIDES, key=lambda g: (g[4], GUIDES.index(g)), reverse=True)

# ---------------------------------------------------------------- Guides hub
sections = []
for cid, heading, intro in CATEGORIES:
    gs = [g for g in GUIDES if g[3] == cid]
    if not gs:
        continue
    lis = '\n'.join(f'          <li><a href="{g[0]}">{g[1]}</a><span>{g[2]} ({"Updated" if g[5] != g[4] else "Published"} <time datetime="{g[5]}">{nice(g[5])}</time>)</span></li>' for g in gs)
    sections.append(f'''      <section class="info-card" id="{cid}" aria-labelledby="{cid}-h">
        <h2 id="{cid}-h" style="margin-top:0">{heading}</h2>
        <p class="note">{intro}</p>
        <ul class="guide-list">
{lis}
        </ul>
      </section>''')
info_page('guides.html', 'focus', 'Guides: Focus, Meditation, Evenings and Sound',
  'Practical, original guides from the MomentLogix team on focused work, simple meditation, evening wind-down routines and background sound.',
  'Guides',
  'Practical guides from the MomentLogix team on working with focus, taking calm breaks, winding down in the evening, and choosing background sound. Each one ends with a way to try it in the timer.',
  '\n'.join(sections) + f'\n      <p class="note">We add new guides regularly. Is there a topic you would like us to cover? Email <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>',
  max(g[5] for g in GUIDES), aside=False,
  schema={"@context": "https://schema.org", "@type": "CollectionPage", "name": "MomentLogix guides", "url": "https://momentlogix.com/guides.html",
          "hasPart": [{"@type": "Article", "headline": g[1], "url": "https://momentlogix.com/" + g[0]} for g in GUIDES]})

for slug, d in SITE_PAGES.items():
    with open(os.path.join(SITE, slug), 'w') as f:
        f.write(render(slug, d))

# Newest guides on the main page (between the markers in index.html)
idx = os.path.join(SITE, 'index.html')
s = open(idx).read()
s = re.sub(r'(<!-- guides:start -->).*?(\n\s*<!-- guides:end -->)', lambda m: m.group(1) + '\n' + items(newest()[:5]) + m.group(2), s, flags=re.S)
open(idx, 'w').write(s)

# sitemap
latest = max(g[5] for g in GUIDES)
entries = [('', latest)] + [(slug, next((g[5] for g in GUIDES if g[0] == slug), None) or d['lastmod']) for slug, d in SITE_PAGES.items()] + [('privacy.html', '2026-12-13')]
with open(os.path.join(SITE, 'sitemap.xml'), 'w') as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for u, lm in entries:
        f.write(f'  <url><loc>https://momentlogix.com/{u}</loc><lastmod>{lm}</lastmod></url>\n')
    f.write('</urlset>\n')
print('built', len(SITE_PAGES), 'pages,', len(GUIDES), 'guides')

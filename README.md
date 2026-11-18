# Hi, I'm Ty 👋

I run **[Caprice Logic Solutions, LLC](https://CapriceLogix.com)**, where I design, build and ship AI-powered web apps, taking each one from idea through payments and into production.

I focus on **AI product development**, **applied AI engineering** and **technical delivery**: turning a real-world problem into a live product with sound security, fair pricing and server-side safeguards on AI costs.

---

## 🚀 Live products

### 🍽️ [Dinner Solver](https://dinnersolver.app)
**Real-life meal planning for busy families.** You enter your budget, your time, what's already in the kitchen and any dietary needs, and it builds a multi-day dinner plan with a grocery list and ideas for using up leftovers.

- AI meal-plan generation and AI recipe images, with **server-enforced daily limits** (including for guests who aren't signed in) to keep AI costs predictable
- Stripe subscriptions with a 7-day free trial; **the server decides payment mode**, so test payments can never unlock paid features
- First-touch **partner and creator attribution** (ref/UTM codes) carried through sign-up and Stripe, with an admin performance report
- Installable PWA

`React` `TypeScript` `Vite` `Tailwind` `Supabase (Postgres, Auth, Edge Functions)` `Stripe` `LLM API` `PWA`

---

### 🐾 [My Pet Dossier](https://mypetdossier.com)
**Organized dog care you can hand to anyone.** Keep health records, care routines and vet details in one place, then share a secure, expiring Care Card with a sitter, walker or neighbor.

- AI document reading that turns a medication label or vet document into structured records, with **per-account daily limits** and a confirm-before-save step
- Private, read-only caregiver links that expire automatically
- Membership through Stripe, with entitlements checked on the server
- Partner attribution and Amazon Associates product ideas

`TanStack Start` `React` `TypeScript` `Tailwind` `Supabase` `Stripe` `LLM API`

---

### 🌱 [Growing Forward](https://growingforward.app)
**Grow food you'll actually eat, from whatever small space you have.** A beginner-friendly growing guide with personalized grow paths, a 7-Day Kickstart, starter-kit lists and a learning library. Part of the proceeds support the Becoming Celestial mission.

- An AI plant matcher that recommends what to grow based on your space, sunlight and time, available to signed-in users with a daily limit
- **Premium access decided on the server**: locked content is never sent to the browser
- Two subscription tiers with identical features (Grower, plus an optional Supporter tier), with Stripe webhooks keeping subscription status in sync

`TanStack Start` `React` `TypeScript` `Tailwind` `Supabase` `Stripe` `LLM API`

---

### 🎁 [Giftometry](https://giftometry.app)
**Find gifts that actually feel personal.** Free gift matching based on personality, interests, astrology, numerology, budget and occasion, with ideas you can shop and gift profiles you can share.

- A rules-based matching engine over a curated catalog of gift ideas, with tests for variety in the results
- Shareable gift-profile links, favorites and budget filters
- Installable PWA; free to use and supported by affiliate links

`TanStack Start` `React` `TypeScript` `Tailwind` `Supabase` `PWA`

---

## 🧪 In pilot

### 📞 [FlowMC's](https://flowemcee.netlify.app): AI receptionist for small businesses
**Turn missed calls into real leads.** A done-for-you AI receptionist for small service businesses (HVAC and home services, barbers, salons) that miss calls while they're working.

- Answers calls in the business's name and is open about being an AI receptionist
- Answers approved questions, captures the caller's name, number, address and issue, and flags urgent jobs
- Books appointments in Google Calendar and emails the owner a summary of each call
- Set up and tested for each business, with the owner approving it before it takes real calls

Version 1 is a live pilot on a temporary site, used to gather feedback from real businesses. Version 2 will add enhancements based on that feedback, plus a permanent domain. Try the voice demo in your browser.

`Voice AI` `LLM` `Prompt design` `Google Calendar` `Lead capture`

---

## 🛠️ How I build

- **AI-assisted development**: I build with AI coding tools (Lovable, Claude), then review every change by its diff and its tests before it goes live
- **Production hardening**: payment mode and access decided on the server, row-level security, server-side limits on AI usage, and safe price changes that keep existing subscribers on their current price
- **Product thinking**: pricing grounded in market research, honest copy, and attribution for creator partnerships

## 📫 Connect

- 🌐 [CapriceLogix.com](https://CapriceLogix.com)
- ✉️ [Tyrone@CapriceLogix.com](mailto:Tyrone@CapriceLogix.com)

<sub>Source code for these commercial products is private. A walkthrough is available on request.</sub>

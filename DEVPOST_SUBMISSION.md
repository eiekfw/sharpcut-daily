# 🏆 Devpost Submission Pack — SharpCut Daily

> Copy-paste ready for **Reddit's Game of the Day Hackathon 2026** (`https://redditgameofday2026.devpost.com/`).

---

## 1. Core Form Fields

- **Project Name**: `SharpCut Daily`
- **Elevator Pitch / Tagline** *(≤ 200 chars)*:
  `One laser slice, exact area ratios — eyeball 50/50 cuts on daily silhouettes, reveal every Redditor's Ghost Blades from Redis, and forge custom playable posts.`
- **App Listing Link**:
  `https://developers.reddit.com/apps/sharpcut-daily`
- **Primary Live Demo Post Link**:
  `https://www.reddit.com/r/sharpcut_daily_dev/comments/1ydvwa7/sharpcut_daily_36_can_you_nail_5050_in_one_slice/`
- **Public Test Subreddit Link**:
  `https://www.reddit.com/r/sharpcut_daily_dev/`
- **Live Community UGC Post Example** *(created via in-game Forge)*:
  `https://www.reddit.com/r/sharpcut_daily_dev/comments/1ye0zpq/community_cut_stepped_lblade_by_uaggravating/`
- **Built With (Tags)**:
  `devvit`, `reddit`, `react`, `typescript`, `tailwindcss`, `hono`, `redis`, `html5-canvas`, `web-audio-api`, `vite`
- **Target Prize Category**:
  - **Best Daily Game ($15,000)**
  - *(Bonus)* Remember to submit the **Official Developer Platform Feedback Survey** on Devpost for the **$200 Feedback Award**!

---

## 2. Project Story ("About the Project")

### Inspiration
The best daily games take **two seconds to understand** and **two minutes to obsess over** — yet most daily web games live on isolated sites where players copy-paste emoji grids out of context. Reddit is already the world's best home for daily rituals, friendly rivalry, and community-created challenges. We wanted to build a tactile, wordless, visually magnetic daily puzzle that feels **impossible to replicate outside Reddit**: slicing asymmetric silhouettes with a single laser blade, then immediately seeing how the rest of the subreddit sliced the exact same shape.

### What it does
**SharpCut Daily** runs natively inside Reddit posts using **Devvit Web Interactive Posts** with dual Inline + Expanded views:

- **Zero-Friction Inline Feed Preview (`splash.html`)**: Scrolling past a post in `r/sharpcut_daily_dev` shows a live animated laser sweeping across today's silhouette, live solver counts and top scores from Devvit Redis, and your current daily streak — with zero inline scroll-traps. One tap launches Expanded Mode (`requestExpandedMode`).
- **3 Escalating Daily Rounds (Fresh every `00:00 UTC`)**:
  1. **Round 1 · Pure Half**: 1 laser slice to eyeball an exact **50% / 50%** split.
  2. **Round 2 · Double Blade**: 2 slices across concave silhouettes to hit **33% / 33% / 33%** (or **50% / 25% / 25%** on alternating days).
  3. **Round 3 · Core Dodge**: 1 slice to hit **50% / 50%** or **70% / 30%** while routing your blade cleanly around a crimson **Forbidden Core Pin**.
- **Community Ghost Blades & Exact Par Line**: After every round, toggle **Ghosts** to overlay real Redditors' cut lines stored in Devvit Redis directly onto the canvas, and toggle **Par Line** to reveal the mathematically optimal cut computed via angular binary search.
- **Native Reddit Community Loop**:
  - **One-Click Spoiler-Free Comment Share**: Posts a crisp Markdown score card with per-round accuracy bars, rank badge (`S+` to `C`), and daily UTC streak directly to the post's comment thread via `reddit.submitComment()`.
  - **Live Precision Curve & Snoovatar Leaderboard**: Real-time 6-band accuracy histogram and top-10 leaderboard with player Snoovatars powered by Devvit Redis.
  - **7-Day Daily Archive & Endless Practice Studio**: Play past days or warm up with per-round `Retry` without affecting daily rankings.
- **Community Shape Forge (UGC → Live Interactive Post)**: Any Redditor can open the **Forge** tab, click grid vertices to craft a custom simple polygon (3–20 vertices with live overlap validation), optionally place a crimson Forbidden Pin, pick a target ratio & material palette, playtest it immediately, and click **Post to Reddit** (`reddit.submitCustomPost`) to publish their creation as a brand-new live Interactive Post with its own dedicated Redis leaderboard and Ghost Blades!
- **Automated Daily Publishing**: A Devvit **Scheduler** cron job (`0 0 * * *`) automatically publishes a fresh `SharpCut Daily #N` Interactive Post every midnight UTC (already verified live in `r/sharpcut_daily_dev`!).

### How we built it
- **Frontend**: React 19, TypeScript (strict mode), Tailwind CSS 4, Vite 8, a high-DPI 60fps HTML5 Canvas slicing studio (spring-animated piece separation, micro-shake, intersection sparks, and `S/S+` confetti bursts), and a zero-dependency **Web Audio API** procedural sound synthesizer.
- **Exact Geometry Engine (`src/shared/geometry.ts`)**: Shared between client and server so every submitted run is **re-verified server-side (anti-cheat)**. Uses a Jordan-curve edge-graph half-plane decomposition algorithm to split arbitrary convex and concave polygons cleanly into separate bridge-free sub-polygons, paired with scanline interior point calculation so percentage badges always land inside curved/concave shapes (like *Lunar Crescent* and *Sky Boomerang*).
- **Backend & Devvit Platform (`src/server/*`)**: Hono serverless API inside Devvit Web accessing `@devvit/web/server` (`redis`, `reddit`, `context`) with zero external API keys or third-party databases:
  - Redis sorted sets (`zAdd`, `zRange`, `zCard`) for daily & UGC leaderboards.
  - Redis hashes for per-round real player Ghost Cuts, 6-band community precision histograms, Snoovatar caching, UTC streak tracking, and UGC polygon storage.
  - Native `reddit.submitCustomPost`, `reddit.submitComment`, `reddit.getCurrentUsername`, `reddit.getSnoovatarUrl`, `onAppInstall` trigger, moderator menu action, and midnight UTC `scheduler` cron task.

### Challenges we ran into
1. **Splitting concave polygons without visual bridges**: Standard Sutherland–Hodgman clipping creates zero-width bridges when slicing concave shapes (like crescents or U-shaped arches) into 3+ pieces. We built an exact Jordan-curve crossing-pair cycle walker with deterministic epsilon vertex-grazing protection, verified by automated unit tests (`npm run test:unit`) asserting `< 1e-3` area conservation across convex, concave, and multi-cut cases.
2. **Guaranteeing solvable Round 3 pin placements**: Early automated testing caught that placing a forbidden pin on a symmetric shape's centroid blocks *all* 50/50 bisectors. We wrote a full-catalog mathematical test suite that verifies all 24 handcrafted silhouettes pass `isSimplePolygon`, have interior label points, and admit `>= 98.5%` pin-dodging solutions for both `50/50` and `70/30` targets.
3. **Devvit Rules inline compliance & mobile ergonomics**: We strictly isolated pointer-capture dragging to Expanded Mode (`game.html`) so the Inline Splash (`splash.html`) never creates a feed scroll-trap, and engineered responsive two-row mobile HUD headers and above-the-fold split layouts for both desktop modals and `390px` mobile screens.

### Accomplishments that we're proud of
- **100% live end-to-end verification on Reddit**: Midnight UTC Scheduler auto-posting (`Daily #36`), Redis streaks & leaderboards, one-click user-authored spoiler-free score comments, and player-forged UGC Interactive Posts (`Community Cut: "Stepped L-Blade"`) are all live and verifiable right now in `r/sharpcut_daily_dev`.
- **Zero external dependencies or fragile API keys**: Pure TypeScript geometry + Web Audio synth + Devvit Redis means instant loads, zero downtime during judging, and 60fps tactile polish on desktop and mobile.
- **Mathematically verified 24-shape catalog** with 7/7 automated unit tests, 0 TypeScript errors, and 0 ESLint warnings.

### What we learned
Designing natively for Reddit shifts a daily game from a solitary puzzle into a shared subreddit moment. Keeping the inline post lightweight and scannable while reserving full-canvas gesture control for Expanded Mode makes the transition from Reddit feed to active play feel effortless.

### What's next
- Weekly **Subreddit Tournament Cups** aggregating 7-day average precision across communities.
- Community-voted **"Featured UGC of the Week"** automatically promoted into the official Daily rotation via Devvit Scheduler.
- Optional **Subreddit Flair rewards** for players achieving 7-day streaks or `S+` Master Blade averages.

---

## 3. Testing Instructions for Judges

1. **Play the Live Daily Post**: Open [`🔪 SharpCut Daily #36`](https://www.reddit.com/r/sharpcut_daily_dev/comments/1ydvwa7/sharpcut_daily_36_can_you_nail_5050_in_one_slice/) in public subreddit [`r/sharpcut_daily_dev`](https://www.reddit.com/r/sharpcut_daily_dev/). Notice the lightweight animated Inline Splash card (scroll past smoothly — zero scroll trap!).
2. **Slice All 3 Rounds**: Click **"Slice Today's Puzzle →"** to open Expanded Mode. Drag straight lines across Rounds 1 (50/50), 2 (2-cut concave split), and 3 (dodge the red core pin). After any slice, toggle **👻 Ghosts** to see other Redditors' real cut lines and **✦ Par Line** to reveal mathematical perfection.
3. **Share & Compete**: On the Summary screen, view the live Community Precision Curve and Top Blades leaderboard, then click **"💬 Post Score to Comments"** to post a spoiler-free Markdown score card directly to the thread.
4. **Try Archive, Practice & UGC Forge**: Switch to **Archive** to play the past 7 days or **Practice Studio** (with instant `↺ Retry`), or open **Forge** to sketch your own custom polygon and click **"🚀 Post to Reddit"** — or play the live community-forged post [`Stepped L-Blade`](https://www.reddit.com/r/sharpcut_daily_dev/comments/1ye0zpq/community_cut_stepped_lblade_by_uaggravating/)!

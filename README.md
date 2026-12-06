# 🔪 SharpCut Daily

**A precision daily geometry-slicing game built natively for Reddit with Devvit Web Interactive Posts.**

Drag a laser blade across today’s artisanal silhouette to split it into exact target area ratios — then reveal every other Redditor’s real **Ghost Blades** overlaid directly on the board, compare your precision on the live community bell curve, post a spoiler-free score card straight to the comments, or forge your own custom shape as a new playable Interactive Post!

---

## ✨ How to Play

1. **Click "Slice Today's Puzzle"** directly from the inline Reddit post preview to open the full-screen SharpCut Studio.
2. **Complete 3 Daily Precision Rounds** (fresh every day at `00:00 UTC`):
   - **Round 1 · Pure Half**: 1 slice to split the silhouette into an exact **50% / 50%** pair.
   - **Round 2 · Double Blade**: 2 slices to carve **33% / 33% / 33%** (or **50% / 25% / 25%** on alternating days).
   - **Round 3 · Core Dodge**: 1 slice to hit **50% / 50%** or **70% / 30%** while routing your blade around a crimson **Forbidden Core Pin**.
3. **Inspect Community Ghost Blades & Exact Par Line**: After every round, toggle **👻 Ghosts** to see real cut lines sliced by other Redditors today, and toggle **✦ Par Line** to reveal the mathematically optimal cut.
4. **Share & Compete**: Post a spoiler-free Markdown score card directly to the thread comments, climb today’s Snoovatar leaderboard, and maintain your daily UTC streak.
5. **Forge Your Own Challenge (UGC)**: Switch to the **Forge** tab to sketch any simple polygon (3–20 vertices), optionally drop a Forbidden Pin, choose a target ratio & palette, and publish it directly to the subreddit as a live **Interactive Post**!

---

## 🛠️ Reddit & Devvit Architecture

- **Devvit Web Dual View Modes**:
  - **Inline Preview (`splash.html`)**: Lightweight, scroll-trap-free feed preview featuring an animated laser sweep over today’s live silhouette, player streak, and live Redis solver count, launching Expanded Mode via `requestExpandedMode()`.
  - **Expanded Studio (`game.html`)**: High-DPI 60fps HTML5 Canvas slicing studio with spring-animated piece separation, spark bursts, procedural Web Audio API sound effects, 7-day Archive, Endless Practice, Leaderboard, and Shape Forge.
- **Built-in Redis Persistence (`@devvit/web/server`)**:
  - Real-time sorted-set daily & per-UGC leaderboards, 6-band community precision histogram, per-round real player Ghost Cut coordinates, Snoovatar caching, and UTC consecutive-day streak tracking.
- **Server-Side Anti-Cheat Verification**:
  - Every submitted run is re-evaluated server-side using the shared exact concave-safe polygon splitting engine (`src/shared/geometry.ts`).
- **Native Reddit APIs & Automation**:
  - `reddit.submitComment()` for one-click spoiler-free result sharing.
  - `reddit.submitCustomPost()` for both **Community Shape Forge (UGC)** and moderator menu posting.
  - **Devvit Scheduler (`0 0 * * *`)** automatically publishes a fresh `SharpCut Daily #N` Interactive Post every midnight UTC.

---

## 🧪 Local Development & Testing

```bash
# Install dependencies
npm install

# Run unit tests (verifies exact concave polygon splitting & all 24 catalog shapes)
npm run test:unit

# Type-check & lint
npm run test:types
npm run lint

# Production build (client + server bundles)
npm run build

# Playtest live inside a Reddit test subreddit
npx devvit login
npm run dev
```

---

## 🏆 Built for Reddit's Game of the Day Hackathon 2026

Zero external API keys or third-party databases required — 100% native to Reddit Devvit Web, React 19, Tailwind CSS 4, Hono, HTML5 Canvas, Web Audio API, and Devvit Redis.

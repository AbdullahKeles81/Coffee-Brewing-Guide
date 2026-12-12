# Drip & Ratio

[brew.kelesa.dev](https://brew.kelesa.dev/)

[English](README.md) · [Türkçe](README.tr.md)

**Drip & Ratio** is an artisan filter coffee brewing companion built with React 19, TypeScript, Tailwind CSS v4, and Three.js. It combines a precision ratio calculator, customizable pour sequences, a live brew timer with an interactive 3D pouring visualizer, hands-free audio/voice cues, a curated recipe & taste troubleshooting library, a brew log journal, and a 1:1 notebook sticker studio. The app uses local-first storage with optional cloud sync and full **English / Turkish (`EN` / `TR`)** support.

![Drip & Ratio — Brew Home](docs/screenshots/01-brew-home.png)

---

## Features

- **Brew Home & Bean Profiles**
  - Manage roast profiles with origin, process, varietal, roast level, rest days, tasting notes, and custom photos.
  - Brew with **Hario V60**, **Clever Coffee Dripper**, **French Press**, or a custom dripper. Select a recipe for each brewer, scale by cup count, preview pour steps, and replay a logged brew in one click.
  - The **Smart Pre-brew Prompt** gives practical dial-in advice without requiring grinder click settings. It uses the latest real brew for the active coffee and method and skips demo logs.
- **Precision Ratio Calculator & Pour Sequence Editor**
  - Adjust coffee dose and ratio, and calculate water retention and net cup yield.
  - Start from **10 built-in pour presets**, reorder steps by drag and drop, edit durations and water percentages, normalize water to 100%, and switch between Water-First and Coffee-First.
  - Add ice, bypass water, and pour into a serving cup with `add_ice`, `bypass_water`, and `serve_cup`.
- **Active Brew Session & Interactive 3D Visualizer**
  - Follow the live ring timer, step milestones, and simulated scale. With **Manual Drawdown Check**, V60 and Clever count overtime in `+s` until you confirm drawdown. Early finishes record the actual elapsed time. French Press completes automatically with a ready alert.
  - Replay keeps the original recipe target as the **source of truth** and records realized duration separately.
  - The procedural **Three.js** station shows pouring, agitation, drawdown, plunging, ice in the carafe or cup, bypass water, serving, and steam. Orbit controls and Cinema mode let you change the view.
  - Hands-free Web Audio chimes and English/Turkish Web Speech cues guide each phase. **Ambient Brew Music** streams tracks and automatically lowers the music volume during cues and chimes.
- **Smart Dial-In & Brew Log Journal**
  - Score each cup from **1–10**, with scores of **9+** highlighted. Optional one-tap tags record **Taste** (Sour / Balanced / Bitter) and **Strength** (Weak / Ideal / Strong).
  - **Delta Analysis** compares each real brew with your previous brew of the same coffee and method. When you score **9+** and finish at least **20 seconds** early or late, you can save the realized timing as a new custom recipe in one click.
  - **In-App Achievements** include 13 bilingual badges. Earn Recipe Engineer, Morning Ritual (a three-day streak), Night Owl, Sticker Customizer, Sticker Collector (10/50/100), Regular (10/50/100), Comparison Maniac, Versatile, and the hidden Impatient badge (shown as `???` until unlocked). The Brew Journal has a collapsible showcase, progress bars, and unlock notifications. Demo logs do not count.
  - View brew totals, average score, and your top brewer. Add manual entries, replay past brews, and export stickers from log cards.
- **Filter Recipes, Barista Guides & 1:1 Sticker Studio**
  - Filter, bookmark, score, create, and edit recipes with custom pour sequences. Explore **Daily Barista Notes** and the interactive **Dial-In Taste Guide**.
  - Make `880×880` PNG or JPG notebook stickers from recipes or brew logs with custom photos, origin text, and tasting notes. Choose Roaster's Label, Polaroid Journal, or Espresso Stamp.
- **Zero-PII Cloud Sync & Local-First Storage**
  - Data is saved in the browser's `localStorage`. Optional Cloudflare D1 Vault sync uses an anonymous `DRIP-...` key to sync across devices without an account. Achievement merges keep the earliest unlocks and highest counters.
  - Export a JSON backup, switch between `EN` / `TR` and `°C` / `°F`, reset demo data, or open the hidden `#admin` tip manager.

---

## Screenshots

| Active Brew Session (3D Visualizer) | Precision Ratio Calculator |
| :---: | :---: |
| ![Active Brew Session 3D](docs/screenshots/02-active-brew-3d.png) | ![Ratio Calculator](docs/screenshots/03-ratio-calculator.png) |

| Master Pour Profiles & Barista Notes | 1:1 Recipe Sticker Studio |
| :---: | :---: |
| ![Filter Recipes](docs/screenshots/04-recipes.png) | ![Sticker Studio](docs/screenshots/05-sticker-studio.png) |

| Brew Log Journal |
| :---: |
| ![Brew Log](docs/screenshots/06-brew-log.png) |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8
- **Styling:** Tailwind CSS v4, Lucide React icons, Plus Jakarta Sans & Space Grotesk typography
- **3D Rendering:** Three.js (procedural geometries, canvas textures, OrbitControls, RoomEnvironment)
- **Audio & Export:** Web Audio API procedural chimes, Web Speech API callouts, Ambient Brew Music streaming with automatic volume ducking, HTML5 Canvas 2D (`880×880` PNG/JPG export)
- **Cloud Sync & Backend:** Cloudflare Workers and Cloudflare D1 (SQLite) with SQL migrations in `migrations/`
- **Testing:** Vitest, jsdom and `node:sqlite`

---

## Getting Started

### Prerequisites
- Node.js 22.22.2+, 24.15+ or 26+ and npm

### Installation

```bash
git clone https://github.com/AbdullahKeles81/Coffee-Brewing-Guide.git
cd Coffee-Brewing-Guide
npm install
```

### Development & Verification

```bash
# Start the local dev server (http://localhost:3000)
npm run dev

# Type-check with TypeScript
npm run lint

# Run the full Vitest suite
npm test

# Build for production
npm run build

# Preview production build
npm run preview

# Optional local Worker and D1 development
npm run db:migrate:local
npm run dev:api
```

The SQL files in `migrations/` are the sole source of the D1 schema. Run `npm run db:migrate:local` before the first local Worker run and after adding migrations. Tests apply the same files to an empty in-memory SQLite database. Run `npm run cf:typegen` after changing Wrangler bindings.

Before a release, compare the remote migration history with the existing schema if a previous Worker created columns automatically. Avoid replaying an `ADD COLUMN` for an existing column. Apply missing migrations before publishing the Worker.

> **Tip Manager (`#admin`):** Navigating to `#admin` in the browser URL opens the hidden content management view for editing, enabling/disabling, or adding localized Barista Notes and Taste Guides.

### Deploying to Cloudflare Workers (Static Assets + GitHub Auto-Deploy)

1. Connect the GitHub repository in **Cloudflare Dashboard → Workers & Pages → Create → Import a repository**.
2. Set **Build command** to `npm run build` and **Deploy command** to `npx wrangler deploy`.
3. Every push to `main` automatically builds and deploys `./dist` via `wrangler.jsonc` with SPA fallback (`single-page-application`), security headers (`public/_headers`), and offline PWA support.

---

## Project Structure

```text
Coffee-Brewing-Guide/
├── docs/screenshots/          # Application screenshots used in documentation
├── public/                    # Static icons, PWA assets, _headers & optimized images
├── migrations/                # D1 SQL migrations
├── src/
│   ├── components/            # Views, modals, PourSequenceEditor, 3D canvas
│   │   ├── AchievementToast.tsx
│   │   ├── AchievementsShowcase.tsx
│   │   ├── DialInBrewFeedback.tsx
│   │   └── three/             # Procedural Three.js models & canvas textures
│   ├── data/                  # Initial roasts, drippers, recipes, logs & tip config
│   ├── i18n/                  # English & Turkish translations
│   ├── lib/                   # Brew math, pour sequences, audio cues, image compression & tests
│   │   ├── achievements.ts
│   │   ├── brewMusicPlayer.ts
│   │   ├── cloudSync.ts
│   │   ├── dialInAssistant.ts
│   │   └── recipeMigration.ts
│   ├── types/                 # TypeScript domain types
│   ├── App.tsx                # Root state & localStorage persistence
│   └── main.tsx               # Application entry point
├── worker/                    # Vault API and data validation
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── wrangler.jsonc             # Cloudflare Worker, static assets, and D1 binding
```

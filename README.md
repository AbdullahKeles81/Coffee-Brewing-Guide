# Drip & Ratio

[English](README.md) · [Türkçe](README.tr.md)

**Drip & Ratio** is an artisan filter coffee brewing companion built with React 19, TypeScript, Tailwind CSS v4, and Three.js. It combines a precision ratio calculator, customizable pour sequences, a live brew timer with an interactive 3D pouring visualizer, hands-free audio/voice cues, a curated recipe & taste troubleshooting library, a brew log journal, and a 1:1 notebook sticker studio—all running locally in the browser with full **English / Turkish (`EN` / `TR`)** support.

![Drip & Ratio — Brew Home](docs/screenshots/01-brew-home.png)

---

## Features

- **Brew Home & Bean Profiles**
  - Manage single-origin roast profiles (origin/process, varietal, roast level, rested days, tasting notes, and custom photos).
  - Switch between **Hario V60**, **Clever Coffee Dripper**, and **French Press**, or create custom drippers with custom ratios, grind sizes, temperatures, and yields.
  - Scale servings by cup count, preview compiled pour steps, replay your latest logged brew in one click, and launch a live session.
- **Precision Ratio Calculator & Pour Sequence Editor**
  - Interactive coffee dose slider/stepper and ratio presets (`1:13.3`, `1:15.0`, `1:16.0`, `1:16.6`, plus custom ratios) with water retention (`2.1×` dose) and net cup yield calculations.
  - Built-in pour sequence presets including **Standard 3-Pour**, **Tetsu Kasuya 4:6**, **Single Continuous Pour**, **Hoffmann 5-Pour Pulse**, **Water-First / Coffee-First** Clever & French Press routines, and **Hoffmann French Press**.
  - Drag-and-drop step reordering, step duration/percentage editing, one-click 100% water normalization, and Water-First / Coffee-First order switching.
- **Active Brew Session & Interactive 3D Visualizer**
  - Live elapsed/target ring timer, step milestones, and simulated scale weight progression.
  - Procedural **Three.js** 3D brewing station rendering V60, Clever Dripper, and French Press rigs with kettle pouring streams, coffee dosing, agitation animations, drawdown/plunge phases, steam, 800 ml carafe fill scaling, orbit controls, and full-screen Cinema mode.
  - Hands-free **Web Audio API** chimes (phase transitions & 3-2-1 countdown ticks) and optional **Web Speech API** voice callouts in English and Turkish.
- **Filter Recipes & Barista Guides**
  - Filter, bookmark, score, create, and edit recipes with custom attached pour sequences.
  - Rotating **Daily Barista Notes** and an interactive **Dial-In Taste Guide** for diagnosing sour, bitter, hollow, or stalled brews.
- **1:1 Notebook Sticker Studio**
  - Export `880×880` PNG or JPG recipe/log cards in three templates (**Roaster's Label**, **Polaroid Journal**, **Espresso Stamp**) with custom origin text, tasting notes, and photos.
- **Brew Log Journal & Local-First Storage**
  - Track total brews, average score, and top brewer; add manual entries, replay past brews, or export stickers directly from any log card.
  - All user data is saved locally in `localStorage`, with `EN` / `TR` language switching, `°C` / `°F` temperature toggling, demo data reset, and a code-hidden `#admin` tip manager.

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
- **Audio & Export:** Web Audio API procedural chimes, Web Speech API callouts, HTML5 Canvas 2D (`880×880` PNG/JPG export)
- **Testing:** Node.js built-in test runner (`node:test`) executed via `tsx`

---

## Getting Started

### Prerequisites
- Node.js (v20+ recommended) and npm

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

# Run all 29 unit tests
npm test

# Build for production
npm run build

# Preview production build
npm run preview
```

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
├── src/
│   ├── components/            # Views, modals, PourSequenceEditor, 3D canvas
│   │   └── three/             # Procedural Three.js models & canvas textures
│   ├── data/                  # Initial roasts, drippers, recipes, logs & tip config
│   ├── i18n/                  # English & Turkish translations
│   ├── lib/                   # Brew math, pour sequences, audio cues, image compression & tests
│   ├── types/                 # TypeScript domain types
│   ├── App.tsx                # Root state & localStorage persistence
│   └── main.tsx               # Application entry point
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── wrangler.jsonc             # Cloudflare Workers Static Assets configuration
```

# AllergyGuard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scaffold a complete static PWA that scans food barcodes and checks them against a personal allergen profile, deployable on GitHub Pages with zero backend.

**Architecture:** Direct-call module pattern — `app.js` owns navigation state and calls pure module functions directly. Each module has one responsibility and no cross-module imports except `scanner.js` receiving status callback from `app.js`. All state persists in `localStorage`.

**Tech Stack:** Vanilla JS ES6 modules, Tailwind CSS CDN, ZXing-js CDN, Open Food Facts API v2, QUnit CDN (tests only), Python http.server for local dev.

---

## File Map

| File | Responsibility |
|------|---------------|
| `index.html` | SPA shell, 4 screen sections, bottom nav, CDN script tags |
| `style.css` | CSS variables, scan-line animation, screen transitions, result banners, nav safe area |
| `manifest.json` | PWA metadata |
| `service-worker.js` | Cache-first static, network-first API |
| `app.js` | Orchestrator: nav state, wires all modules together |
| `modules/analyzer.js` | Pure allergen-matching logic; no DOM |
| `modules/profile.js` | localStorage read/write for profile and history; no DOM |
| `modules/api.js` | Open Food Facts fetch with typed errors; no DOM |
| `modules/ui.js` | All DOM rendering: screens, result, history, error card, chips |
| `modules/scanner.js` | ZXing camera lifecycle; no UI imports |
| `tests/test-analyzer.html` | QUnit browser tests for analyzer.js |
| `tests/test-profile.html` | QUnit browser tests for profile.js |
| `assets/icons/.gitkeep` | Placeholder so icons/ folder is tracked |
| `README.md` | Setup and deployment instructions |

---

### Task 1: Project scaffold

**Files:**
- Create: `manifest.json`
- Create: `.gitignore`
- Create: `assets/icons/.gitkeep`
- Create: `tests/.gitkeep`

- [ ] **Step 1: Create manifest.json**

```json
{
  "name": "AllergyGuard",
  "short_name": "AllergyGuard",
  "description": "Scan food barcodes and check against your allergen profile.",
  "theme_color": "#16a34a",
  "background_color": "#ffffff",
  "display": "standalone",
  "start_url": "./",
  "scope": "./",
  "icons": [
    { "src": "./assets/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "./assets/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

> **Note:** Update `start_url` and `scope` to `/AllergyGuard/` (or your repo name) before publishing to GitHub Pages.

- [ ] **Step 2: Create .gitignore**

```
.DS_Store
.superpowers/
```

- [ ] **Step 3: Create placeholder folders**

```bash
mkdir -p assets/icons tests
touch assets/icons/.gitkeep tests/.gitkeep
```

- [ ] **Step 4: Start the local dev server (keep running throughout development)**

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080` in your browser. You'll see an empty directory listing for now.

- [ ] **Step 5: Commit**

```bash
git add manifest.json .gitignore assets/ tests/
git commit -m "chore: scaffold project structure and manifest"
```

---

### Task 2: service-worker.js

**Files:**
- Create: `service-worker.js`

- [ ] **Step 1: Write service-worker.js**

```javascript
const CACHE_NAME = 'allergyguard-v1';

const STATIC_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './modules/profile.js',
  './modules/scanner.js',
  './modules/api.js',
  './modules/analyzer.js',
  './modules/ui.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Network-first for Open Food Facts API
  if (url.hostname.includes('openfoodfacts.org')) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Cache-first for all static assets
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      });
    })
  );
});
```

- [ ] **Step 2: Commit**

```bash
git add service-worker.js
git commit -m "feat: add service worker with cache-first/network-first strategy"
```

---

### Task 3: style.css

**Files:**
- Create: `style.css`

- [ ] **Step 1: Write style.css**

```css
/* ── Brand tokens ────────────────────────────────────────────── */
:root {
  --color-safe:    #16a34a;
  --color-warning: #ca8a04;
  --color-danger:  #dc2626;
  --color-brand:   #16a34a;
}

/* ── Screen visibility / transitions ────────────────────────── */
.screen {
  opacity: 1;
  transform: translateY(0);
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.screen.hidden {
  display: none !important;
}

/* ── Scan line animation ─────────────────────────────────────── */
@keyframes scanLine {
  0%   { top: 0; }
  100% { top: calc(100% - 2px); }
}

.scan-line {
  position: absolute;
  left: 0;
  width: 100%;
  height: 2px;
  background: #ef4444;
  box-shadow: 0 0 8px 3px rgba(239, 68, 68, 0.55);
  animation: scanLine 2s ease-in-out infinite alternate;
}

/* ── Scanner frame corner accents ───────────────────────────── */
.scan-frame {
  position: relative;
}

.scan-frame::before,
.scan-frame::after {
  content: '';
  position: absolute;
  width: 22px;
  height: 22px;
  border-color: #4ade80;
  border-style: solid;
  pointer-events: none;
}

.scan-frame::before {
  top: -2px;
  left: -2px;
  border-width: 3px 0 0 3px;
  border-radius: 4px 0 0 0;
}

.scan-frame::after {
  bottom: -2px;
  right: -2px;
  border-width: 0 3px 3px 0;
  border-radius: 0 0 4px 0;
}

/* ── Result status banners ───────────────────────────────────── */
.result-banner-danger  { background-color: var(--color-danger); }
.result-banner-warning { background-color: var(--color-warning); }
.result-banner-safe    { background-color: var(--color-safe); }

/* ── Bottom nav ─────────────────────────────────────────────── */
.nav-bar {
  /* iOS safe area — keeps nav above home indicator */
  padding-bottom: env(safe-area-inset-bottom, 0px);
}

.nav-btn {
  transition: color 0.15s ease;
}

.nav-btn.active {
  color: var(--color-brand);
}

/* ── Scanner glow ring ───────────────────────────────────────── */
.scanner-container {
  box-shadow: 0 0 0 4px rgba(22, 163, 74, 0.25);
}
```

- [ ] **Step 2: Commit**

```bash
git add style.css
git commit -m "feat: add stylesheet with scan animation and result banner styles"
```

---

### Task 4: index.html

**Files:**
- Create: `index.html`

- [ ] **Step 1: Write index.html**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="theme-color" content="#16a34a">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <title>AllergyGuard</title>
  <link rel="manifest" href="./manifest.json">
  <link rel="apple-touch-icon" href="./assets/icons/icon-192.png">
  <link rel="stylesheet" href="./style.css">
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = { darkMode: 'class' };
  </script>
  <script src="https://unpkg.com/@zxing/library@latest"></script>
</head>
<body class="bg-gray-100 dark:bg-gray-900 min-h-screen flex flex-col overflow-hidden">

  <!-- ── Profile Screen ─────────────────────────────────────── -->
  <section id="screen-profile" class="screen flex-1 overflow-y-auto pb-24 hidden">
    <div class="sticky top-0 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-4 py-4 z-10">
      <h1 class="text-xl font-bold text-gray-900 dark:text-white">My Allergen Profile</h1>
      <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5">Toggle allergens to check on every scan</p>
    </div>

    <div class="px-4 pt-4">
      <h2 class="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-2">EU 14 Allergens</h2>
    </div>
    <div class="px-4 pb-2 space-y-2" id="allergen-toggles"></div>

    <div class="px-4 py-4">
      <h2 class="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-3">Custom Allergens</h2>
      <div class="flex gap-2 mb-3">
        <input
          id="custom-allergen-input"
          type="text"
          inputmode="text"
          placeholder="e.g. mango, red dye 40"
          class="flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-green-500">
        <button
          id="custom-allergen-add"
          class="px-4 py-2 bg-green-600 text-white rounded-lg font-semibold text-sm active:scale-95 transition-transform">
          Add
        </button>
      </div>
      <div id="custom-chips" class="flex flex-wrap gap-2"></div>
    </div>
  </section>

  <!-- ── Scanner Screen ─────────────────────────────────────── -->
  <section id="screen-scanner" class="screen flex-1 flex flex-col pb-20">
    <div class="sticky top-0 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-4 py-4 z-10">
      <h1 class="text-xl font-bold text-gray-900 dark:text-white">Scan Product</h1>
    </div>
    <div class="flex-1 flex flex-col items-center justify-center px-4 py-6 gap-4">
      <div class="scanner-container relative w-full max-w-sm aspect-square rounded-2xl overflow-hidden bg-black">
        <video id="scanner-video" class="w-full h-full object-cover" playsinline muted></video>
        <div class="absolute inset-0 flex items-center justify-center">
          <div class="scan-frame w-56 h-56 border-2 border-green-400 rounded-xl">
            <div class="scan-line"></div>
          </div>
        </div>
      </div>
      <p id="scanner-status" class="text-sm text-gray-500 dark:text-gray-400 text-center">Point at a barcode…</p>
    </div>
  </section>

  <!-- ── Result Screen ──────────────────────────────────────── -->
  <section id="screen-result" class="screen flex-1 overflow-y-auto pb-24 hidden">
    <div class="sticky top-0 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-4 py-3 z-10 flex items-center gap-3">
      <button id="back-to-scanner" class="flex items-center gap-1 text-green-600 font-semibold text-sm py-1 pr-2">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/>
        </svg>
        Back
      </button>
      <h1 class="text-lg font-bold text-gray-900 dark:text-white">Result</h1>
    </div>
    <div class="px-4 py-4" id="result-content"></div>
  </section>

  <!-- ── History Screen ─────────────────────────────────────── -->
  <section id="screen-history" class="screen flex-1 overflow-y-auto pb-24 hidden">
    <div class="sticky top-0 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-4 py-4 z-10">
      <h1 class="text-xl font-bold text-gray-900 dark:text-white">Scan History</h1>
    </div>
    <div class="px-4 py-4">
      <div id="history-stats"></div>
      <div id="history-list" class="space-y-2"></div>
    </div>
  </section>

  <!-- ── Bottom Navigation ──────────────────────────────────── -->
  <nav class="nav-bar fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 flex z-20">
    <button id="nav-profile" class="nav-btn flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-gray-400 dark:text-gray-500">
      <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
          d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>
      </svg>
      <span class="text-xs">Profile</span>
    </button>
    <button id="nav-scanner" class="nav-btn active flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-gray-400 dark:text-gray-500">
      <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
          d="M4 6h2M4 10h2M4 14h2M4 18h2M18 6h2M18 10h2M18 14h2M18 18h2M8 4v16M16 4v16"/>
      </svg>
      <span class="text-xs">Scan</span>
    </button>
    <button id="nav-history" class="nav-btn flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-gray-400 dark:text-gray-500">
      <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
      </svg>
      <span class="text-xs">History</span>
    </button>
  </nav>

  <script type="module" src="./app.js"></script>
</body>
</html>
```

- [ ] **Step 2: Verify in browser**

Open `http://localhost:8080`. You should see the scanner screen with the viewfinder box and bottom nav. The JS will throw a module-not-found error in the console (app.js doesn't exist yet) — that's expected.

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "feat: add SPA shell with 4 screens and bottom navigation"
```

---

### Task 5: modules/analyzer.js (TDD)

**Files:**
- Create: `tests/test-analyzer.html`
- Create: `modules/analyzer.js`

- [ ] **Step 1: Create tests/test-analyzer.html**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Analyzer Tests — AllergyGuard</title>
  <link rel="stylesheet" href="https://code.jquery.com/qunit/qunit-2.20.0.css">
</head>
<body>
  <div id="qunit"></div>
  <div id="qunit-fixture"></div>
  <script src="https://code.jquery.com/qunit/qunit-2.20.0.js"></script>
  <script type="module">
    import { check, EU_ALLERGENS } from '../modules/analyzer.js';

    QUnit.test('EU_ALLERGENS contains exactly 14 entries', (assert) => {
      assert.equal(EU_ALLERGENS.length, 14);
    });

    QUnit.test('SAFE when profile has allergens but none match product', (assert) => {
      const product = { allergens_tags: ['en:celery'], traces_tags: [], ingredients_text: 'water, salt' };
      const profile  = { allergens: ['peanuts'], customAllergens: [] };
      const result   = check(product, profile);
      assert.equal(result.status, 'SAFE');
      assert.deepEqual(result.matchedAllergens, []);
    });

    QUnit.test('DANGER when profile allergen appears in allergens_tags', (assert) => {
      const product = { allergens_tags: ['en:peanuts'], traces_tags: [], ingredients_text: '' };
      const profile  = { allergens: ['peanuts'], customAllergens: [] };
      const result   = check(product, profile);
      assert.equal(result.status, 'DANGER');
      assert.ok(result.matchedAllergens.includes('peanuts'));
    });

    QUnit.test('strips language prefix from allergens_tags', (assert) => {
      const product = { allergens_tags: ['fr:lait', 'en:milk'], traces_tags: [], ingredients_text: '' };
      const profile  = { allergens: ['milk'], customAllergens: [] };
      const result   = check(product, profile);
      assert.equal(result.status, 'DANGER');
    });

    QUnit.test('WARNING when allergen only in traces_tags', (assert) => {
      const product = { allergens_tags: [], traces_tags: ['en:peanuts'], ingredients_text: '' };
      const profile  = { allergens: ['peanuts'], customAllergens: [] };
      const result   = check(product, profile);
      assert.equal(result.status, 'WARNING');
      assert.ok(result.matchedAllergens.some((m) => m.includes('peanuts')));
    });

    QUnit.test('DANGER overrides WARNING when both apply', (assert) => {
      const product = { allergens_tags: ['en:milk'], traces_tags: ['en:peanuts'], ingredients_text: '' };
      const profile  = { allergens: ['milk', 'peanuts'], customAllergens: [] };
      const result   = check(product, profile);
      assert.equal(result.status, 'DANGER');
    });

    QUnit.test('WARNING for custom allergen found in ingredients_text', (assert) => {
      const product = { allergens_tags: [], traces_tags: [], ingredients_text: 'water, mango extract, sugar' };
      const profile  = { allergens: [], customAllergens: ['mango'] };
      const result   = check(product, profile);
      assert.equal(result.status, 'WARNING');
      assert.ok(result.matchedAllergens.includes('mango'));
    });

    QUnit.test('custom allergen match is case-insensitive', (assert) => {
      const product = { allergens_tags: [], traces_tags: [], ingredients_text: 'Red Dye 40, water' };
      const profile  = { allergens: [], customAllergens: ['red dye 40'] };
      const result   = check(product, profile);
      assert.equal(result.status, 'WARNING');
    });

    QUnit.test('skips custom allergen matching when ingredients_text is absent', (assert) => {
      const product = { allergens_tags: [], traces_tags: [] };
      const profile  = { allergens: [], customAllergens: ['mango'] };
      const result   = check(product, profile);
      assert.equal(result.status, 'SAFE');
    });

    QUnit.test('SAFE when profile is empty', (assert) => {
      const product = { allergens_tags: ['en:peanuts'], traces_tags: ['en:milk'], ingredients_text: 'peanuts' };
      const profile  = { allergens: [], customAllergens: [] };
      const result   = check(product, profile);
      assert.equal(result.status, 'SAFE');
      assert.deepEqual(result.matchedAllergens, []);
    });
  </script>
</body>
</html>
```

- [ ] **Step 2: Open tests in browser to verify they fail**

Navigate to `http://localhost:8080/tests/test-analyzer.html`.

Expected: QUnit loads, all tests show red — "Failed to resolve module specifier" or "check is not a function". This confirms the tests are wired correctly and are waiting for an implementation.

- [ ] **Step 3: Create modules/analyzer.js**

```javascript
// modules/analyzer.js

export const EU_ALLERGENS = [
  'gluten', 'crustaceans', 'eggs', 'fish', 'peanuts',
  'soy', 'milk', 'nuts', 'celery', 'mustard',
  'sesame', 'sulphites', 'lupin', 'molluscs',
];

/**
 * Strip the language prefix from an Open Food Facts allergen tag.
 * "en:peanuts" → "peanuts", "fr:lait" → "lait"
 */
function normalizeTag(tag) {
  return tag.replace(/^[a-z]{2}:/, '').toLowerCase().trim();
}

/**
 * Compare a product against a user profile and return a safety status.
 *
 * @param {object} product   - Raw product object from Open Food Facts API v2
 * @param {object} profile   - { allergens: string[], customAllergens: string[] }
 * @returns {{ status: 'SAFE'|'WARNING'|'DANGER', matchedAllergens: string[] }}
 */
export function check(product, profile) {
  const { allergens = [], customAllergens = [] } = profile;

  const allergenTags  = (product.allergens_tags  || []).map(normalizeTag);
  const tracesTags    = (product.traces_tags      || []).map(normalizeTag);
  const ingredientsText = (product.ingredients_text || '').toLowerCase();

  const matched = [];
  let status = 'SAFE';

  // Check the 14 EU allergens against confirmed-present and traces lists
  for (const allergen of allergens) {
    if (allergenTags.includes(allergen)) {
      matched.push(allergen);
      status = 'DANGER'; // DANGER is terminal — no downgrade
    } else if (tracesTags.includes(allergen) && status !== 'DANGER') {
      matched.push(`${allergen} (traces)`);
      status = 'WARNING';
    }
  }

  // Check custom allergens via substring match against ingredients text
  if (ingredientsText) {
    for (const custom of customAllergens) {
      if (ingredientsText.includes(custom.toLowerCase())) {
        matched.push(custom);
        if (status === 'SAFE') status = 'WARNING';
      }
    }
  }

  return { status, matchedAllergens: matched };
}
```

- [ ] **Step 4: Reload tests and verify they all pass**

Reload `http://localhost:8080/tests/test-analyzer.html`.

Expected: 9 tests, all green.

- [ ] **Step 5: Commit**

```bash
git add modules/analyzer.js tests/test-analyzer.html
git commit -m "feat: add analyzer module with EU allergen matching (TDD)"
```

---

### Task 6: modules/profile.js (TDD)

**Files:**
- Create: `tests/test-profile.html`
- Create: `modules/profile.js`

- [ ] **Step 1: Create tests/test-profile.html**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Profile Tests — AllergyGuard</title>
  <link rel="stylesheet" href="https://code.jquery.com/qunit/qunit-2.20.0.css">
</head>
<body>
  <div id="qunit"></div>
  <div id="qunit-fixture"></div>
  <script src="https://code.jquery.com/qunit/qunit-2.20.0.js"></script>
  <script type="module">
    import { loadProfile, saveProfile, loadHistory, appendHistory, clearHistory } from '../modules/profile.js';

    // Clear storage before and after each test for isolation
    QUnit.testStart(() => localStorage.clear());
    QUnit.testDone(()  => localStorage.clear());

    QUnit.test('loadProfile returns defaults when nothing stored', (assert) => {
      const profile = loadProfile();
      assert.deepEqual(profile.allergens, []);
      assert.deepEqual(profile.customAllergens, []);
    });

    QUnit.test('saveProfile + loadProfile round-trips correctly', (assert) => {
      saveProfile({ allergens: ['peanuts', 'milk'], customAllergens: ['mango'] });
      const profile = loadProfile();
      assert.deepEqual(profile.allergens, ['peanuts', 'milk']);
      assert.deepEqual(profile.customAllergens, ['mango']);
    });

    QUnit.test('loadProfile returns defaults when stored JSON is corrupt', (assert) => {
      localStorage.setItem('allergyguard_profile', '{bad json}');
      const profile = loadProfile();
      assert.deepEqual(profile.allergens, []);
      assert.deepEqual(profile.customAllergens, []);
    });

    QUnit.test('loadHistory returns empty array when nothing stored', (assert) => {
      assert.deepEqual(loadHistory(), []);
    });

    QUnit.test('appendHistory prepends entries (newest first)', (assert) => {
      appendHistory({ id: '1', productName: 'A', status: 'SAFE',   timestamp: 1 });
      appendHistory({ id: '2', productName: 'B', status: 'DANGER', timestamp: 2 });
      const history = loadHistory();
      assert.equal(history[0].id, '2');
      assert.equal(history[1].id, '1');
    });

    QUnit.test('appendHistory caps at 50 entries', (assert) => {
      for (let i = 0; i < 55; i++) {
        appendHistory({ id: String(i), productName: `P${i}`, status: 'SAFE', timestamp: i });
      }
      assert.equal(loadHistory().length, 50);
    });

    QUnit.test('clearHistory removes all entries', (assert) => {
      appendHistory({ id: '1', productName: 'A', status: 'SAFE', timestamp: 1 });
      clearHistory();
      assert.deepEqual(loadHistory(), []);
    });
  </script>
</body>
</html>
```

- [ ] **Step 2: Open tests to verify they fail**

Navigate to `http://localhost:8080/tests/test-profile.html`.

Expected: all 7 tests red (module not found).

- [ ] **Step 3: Create modules/profile.js**

```javascript
// modules/profile.js

const PROFILE_KEY = 'allergyguard_profile';
const HISTORY_KEY = 'allergyguard_history';
const HISTORY_MAX = 50;

/** @returns {{ allergens: string[], customAllergens: string[] }} */
export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { allergens: [], customAllergens: [] };
    return JSON.parse(raw);
  } catch {
    return { allergens: [], customAllergens: [] };
  }
}

/** @param {{ allergens: string[], customAllergens: string[] }} profile */
export function saveProfile(profile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

/**
 * @returns {Array<{
 *   id: string, barcode: string, productName: string, brand: string,
 *   status: 'SAFE'|'WARNING'|'DANGER', matchedAllergens: string[],
 *   timestamp: number, imageUrl: string
 * }>}
 */
export function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

/** Prepend an entry to history, capped at HISTORY_MAX. */
export function appendHistory(entry) {
  const history = loadHistory();
  history.unshift(entry);
  if (history.length > HISTORY_MAX) history.splice(HISTORY_MAX);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

export function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
}
```

- [ ] **Step 4: Reload tests and verify they all pass**

Reload `http://localhost:8080/tests/test-profile.html`.

Expected: 7 tests, all green.

- [ ] **Step 5: Commit**

```bash
git add modules/profile.js tests/test-profile.html
git commit -m "feat: add profile/history persistence module (TDD)"
```

---

### Task 7: modules/api.js

**Files:**
- Create: `modules/api.js`

- [ ] **Step 1: Create modules/api.js**

```javascript
// modules/api.js

const BASE_URL = 'https://world.openfoodfacts.org/api/v2/product';
const TIMEOUT_MS = 10_000;
const FIELDS = 'product_name,brands,allergens_tags,traces_tags,ingredients_text,image_url';

export class ApiError extends Error {
  /** @param {'not_found'|'offline'|'timeout'|'server_error'} type */
  constructor(type, message) {
    super(message);
    this.type = type;
  }
}

/**
 * Fetch a product from Open Food Facts by barcode.
 * Throws ApiError on every failure path.
 *
 * @param {string} barcode
 * @returns {Promise<object>} Raw product object from the API
 */
export async function fetchProduct(barcode) {
  if (!navigator.onLine) {
    throw new ApiError('offline', 'No internet connection');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(
      `${BASE_URL}/${barcode}?fields=${FIELDS}`,
      { signal: controller.signal }
    );

    if (!response.ok) {
      throw new ApiError('server_error', `Server returned ${response.status}`);
    }

    const data = await response.json();

    if (data.status === 0 || !data.product) {
      throw new ApiError('not_found', 'Product not found in database');
    }

    return data.product;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err.name === 'AbortError') throw new ApiError('timeout', 'Request timed out');
    throw new ApiError('offline', 'Network error');
  } finally {
    clearTimeout(timer);
  }
}
```

- [ ] **Step 2: Manual smoke test**

Open the browser console at `http://localhost:8080` and run:

```javascript
import('./modules/api.js').then(async ({ fetchProduct }) => {
  const p = await fetchProduct('3017620422003'); // Nutella
  console.log(p.product_name, p.allergens_tags);
});
```

Expected: logs `"Nutella"` and an array containing `"en:milk"`, `"en:nuts"`.

- [ ] **Step 3: Commit**

```bash
git add modules/api.js
git commit -m "feat: add api module with typed errors and request timeout"
```

---

### Task 8: modules/ui.js

**Files:**
- Create: `modules/ui.js`

- [ ] **Step 1: Create modules/ui.js**

```javascript
// modules/ui.js
// All DOM rendering. No imports from other app modules.

const SCREENS = ['profile', 'scanner', 'result', 'history'];

// ── Navigation ─────────────────────────────────────────────────

/**
 * Show one screen and update the active nav tab.
 * The result screen keeps the scanner tab highlighted.
 *
 * @param {'profile'|'scanner'|'result'|'history'} name
 */
export function showScreen(name) {
  SCREENS.forEach((id) => {
    const el = document.getElementById(`screen-${id}`);
    if (el) el.classList.toggle('hidden', id !== name);
  });

  const activeTab = name === 'result' ? 'scanner' : name;
  ['profile', 'scanner', 'history'].forEach((id) => {
    const btn = document.getElementById(`nav-${id}`);
    if (btn) btn.classList.toggle('active', id === activeTab);
  });
}

// ── Profile screen ─────────────────────────────────────────────

/**
 * Render allergen toggles and custom chip list.
 *
 * @param {object}   profile      - { allergens: string[], customAllergens: string[] }
 * @param {string[]} allergenList - The 14 EU allergen keys
 * @param {function} onToggle     - Called with the updated allergens array on every checkbox change
 */
export function renderProfile(profile, allergenList, onToggle) {
  const container = document.getElementById('allergen-toggles');
  if (!container) return;

  container.innerHTML = allergenList.map((allergen) => `
    <label class="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-gray-800 cursor-pointer select-none">
      <input
        type="checkbox"
        class="w-5 h-5 rounded accent-green-600 cursor-pointer"
        data-allergen="${allergen}"
        ${profile.allergens.includes(allergen) ? 'checked' : ''}>
      <span class="capitalize text-gray-800 dark:text-gray-200 text-sm font-medium">${allergen}</span>
    </label>
  `).join('');

  container.addEventListener('change', () => {
    const checked = [...container.querySelectorAll('input:checked')].map((el) => el.dataset.allergen);
    onToggle(checked);
  });

  renderCustomChips(profile.customAllergens || []);
}

/**
 * Re-render the custom allergen chip list.
 * @param {string[]} customs
 */
export function renderCustomChips(customs) {
  const el = document.getElementById('custom-chips');
  if (!el) return;
  el.innerHTML = customs.length
    ? customs.map((c) => `
        <span class="flex items-center gap-1 px-3 py-1 bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200 rounded-full text-sm font-medium">
          ${escapeHtml(c)}
          <button class="chip-remove ml-1 leading-none text-green-600 dark:text-green-400 font-bold text-base" data-custom="${escapeHtml(c)}" aria-label="Remove ${escapeHtml(c)}">&times;</button>
        </span>
      `).join('')
    : '<p class="text-sm text-gray-400 dark:text-gray-500">No custom allergens added</p>';
}

// ── Scanner screen ─────────────────────────────────────────────

/** Update the status text below the viewfinder. */
export function setScannerStatus(text) {
  const el = document.getElementById('scanner-status');
  if (el) el.textContent = text;
}

// ── Result screen ──────────────────────────────────────────────

/**
 * Render a product result in the result screen and navigate to it.
 *
 * @param {object} product  - { product_name, brands, image_url, ingredients_text }
 * @param {object} analysis - { status: 'SAFE'|'WARNING'|'DANGER', matchedAllergens: string[] }
 */
export function showResult(product, analysis) {
  const el = document.getElementById('result-content');
  if (!el) return;

  const bannerClass = {
    DANGER:  'bg-red-600',
    WARNING: 'bg-yellow-500',
    SAFE:    'bg-green-600',
  }[analysis.status] ?? 'bg-gray-500';

  const allergenList = analysis.matchedAllergens.length
    ? `<p class="text-sm mt-1 opacity-90">Contains: ${analysis.matchedAllergens.map(escapeHtml).join(', ')}</p>`
    : '';

  const image = product.image_url
    ? `<img src="${escapeHtml(product.image_url)}"
            class="w-20 h-20 object-contain rounded-lg border border-gray-200 dark:border-gray-700 flex-shrink-0 bg-white"
            alt="" loading="lazy">`
    : '';

  const ingredients = product.ingredients_text
    ? `<div class="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 mt-4">
        <h3 class="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-2">Ingredients</h3>
        <p class="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">${escapeHtml(product.ingredients_text)}</p>
       </div>`
    : '';

  el.innerHTML = `
    <div class="${bannerClass} text-white text-center py-5 px-6 rounded-2xl mb-4">
      <span class="text-3xl font-extrabold tracking-wide">${analysis.status}</span>
      ${allergenList}
    </div>
    <div class="flex gap-4 items-start bg-white dark:bg-gray-800 rounded-xl p-4">
      ${image}
      <div class="min-w-0">
        <p class="font-bold text-gray-900 dark:text-white leading-snug">
          ${escapeHtml(product.product_name || 'Unknown product')}
        </p>
        <p class="text-sm text-gray-400 dark:text-gray-500 mt-0.5">
          ${escapeHtml(product.brands || '')}
        </p>
      </div>
    </div>
    ${ingredients}
  `;

  showScreen('result');
}

// ── Error card ─────────────────────────────────────────────────

const ERROR_MESSAGES = {
  not_found:    { icon: '🔍', title: 'Product Not Found',  desc: "This product isn't in the Open Food Facts database yet." },
  offline:      { icon: '📡', title: 'No Internet',        desc: 'Check your connection and try again.' },
  timeout:      { icon: '⏱',  title: 'Request Timed Out',  desc: 'The server took too long to respond.' },
  server_error: { icon: '⚠️', title: 'Server Error',       desc: 'Something went wrong on the server.' },
  camera:       { icon: '📷', title: 'Camera Blocked',     desc: 'Allow camera access in your browser settings, then tap Try Again.' },
};

/**
 * Render an error card in the result screen and navigate to it.
 *
 * @param {'not_found'|'offline'|'timeout'|'server_error'|'camera'} type
 * @param {function} retryFn - Called when the user taps "Try Again"
 */
export function showError(type, retryFn) {
  const el = document.getElementById('result-content');
  if (!el) return;

  const msg = ERROR_MESSAGES[type] ?? ERROR_MESSAGES.server_error;

  el.innerHTML = `
    <div class="flex flex-col items-center text-center py-16 px-6">
      <span class="text-6xl mb-5" role="img" aria-label="${msg.title}">${msg.icon}</span>
      <h2 class="text-xl font-bold text-gray-900 dark:text-white mb-2">${msg.title}</h2>
      <p class="text-gray-500 dark:text-gray-400 text-sm leading-relaxed mb-10">${msg.desc}</p>
      <button id="retry-btn"
        class="px-8 py-3 bg-green-600 text-white rounded-2xl font-semibold text-base active:scale-95 transition-transform shadow-sm">
        Try Again
      </button>
    </div>
  `;

  document.getElementById('retry-btn')?.addEventListener('click', retryFn);
  showScreen('result');
}

// ── History screen ─────────────────────────────────────────────

/**
 * Render the stats header and history item list.
 *
 * @param {Array} history - Array of history entries from profile.loadHistory()
 */
export function renderHistory(history) {
  const statsEl = document.getElementById('history-stats');
  const listEl  = document.getElementById('history-list');
  if (!statsEl || !listEl) return;

  const counts = { SAFE: 0, WARNING: 0, DANGER: 0 };
  history.forEach((h) => { if (h.status in counts) counts[h.status]++; });

  statsEl.innerHTML = `
    <div class="grid grid-cols-4 gap-2 p-4 bg-white dark:bg-gray-800 rounded-2xl mb-4 text-center">
      <div>
        <p class="text-2xl font-bold text-gray-900 dark:text-white">${history.length}</p>
        <p class="text-xs text-gray-400 mt-0.5">Total</p>
      </div>
      <div>
        <p class="text-2xl font-bold text-green-600">${counts.SAFE}</p>
        <p class="text-xs text-gray-400 mt-0.5">Safe</p>
      </div>
      <div>
        <p class="text-2xl font-bold text-yellow-500">${counts.WARNING}</p>
        <p class="text-xs text-gray-400 mt-0.5">Warning</p>
      </div>
      <div>
        <p class="text-2xl font-bold text-red-600">${counts.DANGER}</p>
        <p class="text-xs text-gray-400 mt-0.5">Danger</p>
      </div>
    </div>
  `;

  if (history.length === 0) {
    listEl.innerHTML = `
      <div class="flex flex-col items-center py-16 text-center">
        <span class="text-5xl mb-4">📋</span>
        <p class="text-gray-400 dark:text-gray-500">No scans yet — start scanning!</p>
      </div>
    `;
    return;
  }

  const badgeClass = {
    SAFE:    'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300',
    WARNING: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300',
    DANGER:  'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300',
  };

  listEl.innerHTML = history.map((item, idx) => `
    <div class="history-item flex items-center gap-3 p-4 bg-white dark:bg-gray-800 rounded-xl cursor-pointer active:scale-95 transition-transform"
         data-index="${idx}" role="button" tabindex="0">
      <div class="flex-1 min-w-0">
        <p class="font-semibold text-gray-900 dark:text-white truncate text-sm">
          ${escapeHtml(item.productName || 'Unknown product')}
        </p>
        <p class="text-xs text-gray-400 mt-0.5">
          ${new Date(item.timestamp).toLocaleDateString()} · ${escapeHtml(item.barcode || '')}
        </p>
      </div>
      <span class="px-2 py-1 rounded-full text-xs font-bold flex-shrink-0 ${badgeClass[item.status] ?? ''}">
        ${item.status}
      </span>
    </div>
  `).join('');
}

// ── Utilities ──────────────────────────────────────────────────

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
```

- [ ] **Step 2: Commit**

```bash
git add modules/ui.js
git commit -m "feat: add UI module with result, history, and error card rendering"
```

---

### Task 9: modules/scanner.js

**Files:**
- Create: `modules/scanner.js`

- [ ] **Step 1: Create modules/scanner.js**

```javascript
// modules/scanner.js
// Owns the ZXing camera lifecycle. No imports from other app modules.

let reader = null;
let scanning = false;

/**
 * Start the barcode scanner.
 *
 * @param {function} onDecode   - Called with the decoded string when a barcode is found
 * @param {function} onStatus   - Called with a status string for the UI label
 * @throws {Error} with .type = 'camera' if permission is denied or no camera found
 */
export async function startScanner(onDecode, onStatus) {
  if (scanning) return;

  const videoEl = document.getElementById('scanner-video');
  if (!videoEl) throw new Error('Missing #scanner-video element');

  onStatus('Starting camera…');

  let devices;
  try {
    devices = await window.ZXing.BrowserCodeReader.listVideoInputDevices();
  } catch (err) {
    const e = new Error('Camera permission denied');
    e.type = 'camera';
    throw e;
  }

  if (!devices || devices.length === 0) {
    const e = new Error('No camera found');
    e.type = 'camera';
    throw e;
  }

  // Prefer a back/rear/environment camera; fall back to first available
  const camera =
    devices.find((d) => /back|rear|environment/i.test(d.label)) ?? devices[0];

  reader = new window.ZXing.BrowserMultiFormatReader();
  scanning = true;
  onStatus('Point at a barcode…');

  try {
    await reader.decodeFromVideoDevice(camera.deviceId, videoEl, (result, err) => {
      if (result && scanning) {
        scanning = false;
        reader.reset();
        reader = null;
        onDecode(result.getText());
      }
      // ZXing fires err on every frame that has no barcode — ignore these
    });
  } catch (err) {
    scanning = false;
    reader = null;
    if (err.name === 'NotAllowedError') {
      const e = new Error('Camera permission denied');
      e.type = 'camera';
      throw e;
    }
    throw err;
  }
}

/** Stop the scanner and release the camera. */
export function stopScanner() {
  if (reader) {
    reader.reset();
    reader = null;
  }
  scanning = false;
}
```

- [ ] **Step 2: Commit**

```bash
git add modules/scanner.js
git commit -m "feat: add scanner module with ZXing camera lifecycle"
```

---

### Task 10: app.js

**Files:**
- Create: `app.js`

- [ ] **Step 1: Create app.js**

```javascript
// app.js — orchestrator
import { loadProfile, saveProfile, loadHistory, appendHistory } from './modules/profile.js';
import { startScanner, stopScanner }                            from './modules/scanner.js';
import { fetchProduct }                                         from './modules/api.js';
import { check, EU_ALLERGENS }                                  from './modules/analyzer.js';
import {
  showScreen,
  renderProfile,
  renderCustomChips,
  showResult,
  showError,
  renderHistory,
  setScannerStatus,
} from './modules/ui.js';

// Current logical screen (used to guard redundant camera stops)
let currentScreen = 'scanner';

// ── Scan flow ──────────────────────────────────────────────────

async function handleBarcode(barcode) {
  stopScanner();

  // Show spinner while fetching
  const resultContent = document.getElementById('result-content');
  if (resultContent) {
    resultContent.innerHTML = `
      <div class="flex flex-col items-center py-20">
        <div class="w-10 h-10 border-4 border-green-600 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p class="text-sm text-gray-500 dark:text-gray-400">Looking up product…</p>
      </div>
    `;
  }
  showScreen('result');

  const profile = loadProfile();

  try {
    const product  = await fetchProduct(barcode);
    const analysis = check(product, profile);

    appendHistory({
      id:              String(Date.now()),
      barcode,
      productName:     product.product_name  || 'Unknown',
      brand:           product.brands        || '',
      status:          analysis.status,
      matchedAllergens: analysis.matchedAllergens,
      timestamp:       Date.now(),
      imageUrl:        product.image_url     || '',
    });

    showResult(product, analysis);
  } catch (err) {
    showError(err.type ?? 'server_error', () => {
      navigate('scanner');
    });
  }
}

async function startScannerSafe() {
  try {
    await startScanner(handleBarcode, setScannerStatus);
  } catch (err) {
    showError('camera', () => navigate('scanner'));
  }
}

// ── Navigation ─────────────────────────────────────────────────

function navigate(screen) {
  if (currentScreen === screen && screen !== 'scanner') return;

  // Stop camera when leaving scanner or result screens
  if (currentScreen === 'scanner' || currentScreen === 'result') {
    stopScanner();
  }

  currentScreen = screen;
  showScreen(screen);

  if (screen === 'scanner') {
    startScannerSafe();

  } else if (screen === 'profile') {
    const profile = loadProfile();
    renderProfile(profile, EU_ALLERGENS, (checkedAllergens) => {
      const latest = loadProfile();
      latest.allergens = checkedAllergens;
      saveProfile(latest);
    });
    wireCustomAllergenInput();

  } else if (screen === 'history') {
    renderHistory(loadHistory());
    wireHistoryTaps();
  }
}

// ── Custom allergen input ──────────────────────────────────────

function wireCustomAllergenInput() {
  const input  = document.getElementById('custom-allergen-input');
  const addBtn = document.getElementById('custom-allergen-add');
  const chips  = document.getElementById('custom-chips');

  function addCustom() {
    const val = input?.value.trim().toLowerCase();
    if (!val) return;
    const profile = loadProfile();
    if (!profile.customAllergens.includes(val)) {
      profile.customAllergens.push(val);
      saveProfile(profile);
      renderCustomChips(profile.customAllergens);
    }
    if (input) input.value = '';
  }

  // Remove old listeners by replacing nodes
  const newInput  = input?.cloneNode(true);
  const newAddBtn = addBtn?.cloneNode(true);
  input?.parentNode?.replaceChild(newInput,  input);
  addBtn?.parentNode?.replaceChild(newAddBtn, addBtn);

  newAddBtn?.addEventListener('click', addCustom);
  newInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') addCustom(); });

  chips?.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-remove');
    if (!btn) return;
    const val = btn.dataset.custom;
    const profile = loadProfile();
    profile.customAllergens = profile.customAllergens.filter((c) => c !== val);
    saveProfile(profile);
    renderCustomChips(profile.customAllergens);
  });
}

// ── History taps ───────────────────────────────────────────────

function wireHistoryTaps() {
  const listEl = document.getElementById('history-list');
  if (!listEl) return;

  // Clone node to avoid stacking event listeners on re-visits
  const newList = listEl.cloneNode(true);
  listEl.parentNode?.replaceChild(newList, listEl);

  newList.addEventListener('click', (e) => {
    const item = e.target.closest('.history-item');
    if (!item) return;
    const idx   = parseInt(item.dataset.index, 10);
    const entry = loadHistory()[idx];
    if (!entry) return;

    currentScreen = 'result';
    showResult(
      {
        product_name:     entry.productName,
        brands:           entry.brand,
        image_url:        entry.imageUrl,
        ingredients_text: '',
      },
      {
        status:          entry.status,
        matchedAllergens: entry.matchedAllergens,
      }
    );
  });
}

// ── Boot ───────────────────────────────────────────────────────

function init() {
  document.getElementById('nav-profile')?.addEventListener('click', () => navigate('profile'));
  document.getElementById('nav-scanner')?.addEventListener('click', () => navigate('scanner'));
  document.getElementById('nav-history')?.addEventListener('click', () => navigate('history'));

  document.getElementById('back-to-scanner')?.addEventListener('click', () => navigate('scanner'));

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch(console.error);
  }

  navigate('scanner');
}

init();
```

- [ ] **Step 2: Smoke test in browser**

Open `http://localhost:8080`. You should see:
- Scanner screen with animated red scan line
- "Point at a barcode…" status text
- Bottom nav with Scan tab highlighted in green
- No console errors

Tap **Profile** → allergen toggles appear. Toggle one and reload the page → the toggle state persists.

Tap **History** → empty state ("No scans yet").

- [ ] **Step 3: Commit**

```bash
git add app.js
git commit -m "feat: add app orchestrator wiring all modules together"
```

---

### Task 11: README.md

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Write README.md**

```markdown
# AllergyGuard

A mobile-first PWA that scans food product barcodes and checks them against your personal allergen profile. Zero backend — runs entirely in the browser and deploys to GitHub Pages.

## Features

- Scan barcodes with your device camera (ZXing-js)
- Product data from the Open Food Facts database (no API key required)
- 14 EU allergens as one-tap toggles
- Add custom allergens (e.g. "mango", "red dye 40")
- SAFE / WARNING / DANGER result with matched allergen list
- Scan history with stats (last 50 scans, stored in localStorage)
- Works offline for previously cached products (service worker)
- Installable as a PWA

## Local development

```bash
# Serve the app locally (required for ES modules + camera)
python3 -m http.server 8080
# Open http://localhost:8080

# Run unit tests
# Analyzer: http://localhost:8080/tests/test-analyzer.html
# Profile:  http://localhost:8080/tests/test-profile.html
```

## Deploying to GitHub Pages

1. In `manifest.json`, update `start_url` and `scope` to your Pages subpath:
   ```json
   "start_url": "/AllergyGuard/",
   "scope":     "/AllergyGuard/"
   ```
2. Push to GitHub and enable Pages (Settings → Pages → Deploy from branch → `main` / `root`).
3. Add icon PNGs at `assets/icons/icon-192.png` and `assets/icons/icon-512.png` before publishing.

## Tech stack

| Concern | Library |
|---------|---------|
| Styling | Tailwind CSS (CDN) |
| Barcode scanning | ZXing-js (CDN) |
| Product data | Open Food Facts API v2 |
| Persistence | localStorage |
| Tests | QUnit (CDN, browser-based) |

## Allergen coverage

The 14 EU-regulated allergens are checked against the `allergens_tags` and `traces_tags` fields returned by Open Food Facts. Custom allergens are matched via substring search against the full `ingredients_text`.

| Status | Meaning |
|--------|---------|
| DANGER | One or more profile allergens confirmed present (`allergens_tags`) |
| WARNING | Allergen found in traces only, or custom allergen found in ingredients text |
| SAFE | No profile allergens detected |
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: add README with setup, deployment, and allergen coverage notes"
```

---

## Self-Review

### Spec coverage

| Spec requirement | Task |
|-----------------|------|
| File structure exactly as specified | Tasks 1–11 |
| SPA with 3 screen sections (profile, scanner, result) | Task 4, 10 |
| Mobile-first viewport meta | Task 4 |
| Tailwind CSS CDN | Task 4 |
| ZXing-js CDN | Task 4 |
| `app.js` as `type="module"` | Task 4 |
| Bottom nav: Profile / Scan / History | Task 4 |
| Dark mode via Tailwind `class` strategy | Task 4 |
| PWA manifest (name, theme, standalone, start_url) | Task 1 |
| Cache-first static / network-first API | Task 2 |
| Cache name `allergyguard-v1` | Task 2 |
| CSS variables for brand colors | Task 3 |
| Animated scan line | Task 3 |
| Screen transition animations | Task 3 |
| Result banners DANGER/WARNING/SAFE | Tasks 3, 8 |
| iOS safe area bottom nav | Task 3 |
| 14 EU allergens as toggles | Task 10 (via ui.js) |
| Custom allergen chip input | Task 10 |
| History with summary stats | Task 8 |
| Graceful error cards with retry | Task 8 |
| History tap re-shows result | Task 10 |
| History capped at 50 entries | Task 6 |
| Relative URLs for GitHub Pages | All tasks |
| `assets/icons/` placeholder | Task 1 |
| README | Task 11 |

All spec requirements are covered. ✓

# AllergyGuard — Design Spec
**Date:** 2026-04-14  
**Status:** Approved

---

## Overview

AllergyGuard is a static, zero-backend PWA that lets users scan food product barcodes and instantly check them against a personal allergen profile. It is deployable on GitHub Pages with no server required.

---

## Tech Stack

| Concern | Choice |
|---------|--------|
| Language | Pure HTML5 / CSS3 / Vanilla JavaScript (ES6 modules) |
| Styling | Tailwind CSS via CDN |
| Barcode scanning | ZXing-js via CDN (`https://unpkg.com/@zxing/library@latest`) |
| Product data | Open Food Facts API v2 (public, no auth) |
| Persistence | `localStorage` |
| Deployment | GitHub Pages (static, relative paths throughout) |

---

## File Structure

```
allergyguard/
├── index.html
├── style.css
├── app.js
├── manifest.json
├── service-worker.js
├── modules/
│   ├── profile.js
│   ├── scanner.js
│   ├── api.js
│   ├── analyzer.js
│   └── ui.js
├── assets/
│   └── icons/          # icon-192.png, icon-512.png (must be added before publishing)
└── README.md
```

---

## Architecture: Direct-call modules (Approach A)

`app.js` is the central orchestrator. It imports all modules and calls their exported functions directly. State flows top-down from `app.js`.

```
app.js (orchestrator)
 ├── imports all modules
 ├── owns navigation state (currentScreen)
 ├── wires up bottom nav clicks
 └── calls module functions in response to user actions

modules/
 ├── profile.js   — read/write allergen profile to localStorage
 ├── scanner.js   — own the ZXing reader, camera lifecycle (start/stop)
 ├── api.js       — fetch product from Open Food Facts, handle errors
 ├── analyzer.js  — compare product ingredients against profile allergens
 └── ui.js        — show/hide screens, render result/history, show error cards
```

### Scan flow (happy path)

1. `scanner.js` decodes a barcode → calls back into `app.js` with the barcode string
2. `app.js` stops the scanner, calls `api.fetchProduct(barcode)`
3. On success, calls `analyzer.check(product, profile)` → returns `{ status, matchedAllergens }`
4. Calls `ui.showResult(product, analysis)` and `profile.appendHistory(entry)`
5. On any error, calls `ui.showError(type, retryFn)`

---

## Data Model (localStorage)

### `allergyguard_profile`

```json
{
  "allergens": ["gluten", "peanuts", "milk"],
  "customAllergens": ["mango", "red dye 40"]
}
```

- `allergens`: array of keys from the fixed 14-allergen list
- `customAllergens`: lowercase, trimmed free-text entries added by the user

### `allergyguard_history`

Array, newest-first, capped at 50 entries.

```json
[
  {
    "id": "1713100000000",
    "barcode": "3017620422003",
    "productName": "Nutella",
    "brand": "Ferrero",
    "status": "DANGER",
    "matchedAllergens": ["peanuts", "milk"],
    "timestamp": 1713100000000,
    "imageUrl": "https://..."
  }
]
```

### 14 EU Allergens (hardcoded in `analyzer.js`)

`gluten`, `crustaceans`, `eggs`, `fish`, `peanuts`, `soy`, `milk`, `nuts`, `celery`, `mustard`, `sesame`, `sulphites`, `lupin`, `molluscs`

---

## Analyzer Logic

The analyzer checks the Open Food Facts response against both `allergens` and `customAllergens`.

| Status | Condition |
|--------|-----------|
| **DANGER** | One or more profile allergens found in `allergens_tags` (confirmed present) |
| **WARNING** | Allergen found only in `traces_tags` (may contain traces), or custom allergen found in `ingredients_text` |
| **SAFE** | No profile allergens detected |

- `allergens_tags` entries are prefixed (e.g. `"en:peanuts"`); strip the language prefix before comparing
- Custom allergens are matched via case-insensitive substring search against `ingredients_text`; if `ingredients_text` is absent, custom allergen matching is skipped and treated as no match
- DANGER takes precedence over WARNING if both apply

---

## Screen Flow & Navigation

### Bottom nav → screens

```
Bottom nav:  [Profile]  [Scan]  [History]

Screens:     profile    scanner  history
                          ↓
                        result  (overlays scanner tab; Scan tab stays highlighted)
```

### Navigation rules

- Switching away from Scan tab stops the camera
- Switching back to Scan tab restarts the camera
- Result screen is not a tab — appears in place of the scanner view after a successful decode
- A "← Back" button on the result screen returns to the scanner (camera restarts)
- Tapping a history entry re-renders the result screen with stored data (no API call)

### Screen responsibilities

| Screen | Content |
|--------|---------|
| **Profile** | 14 allergen toggles (grouped by category) + custom allergen chip input with add/remove |
| **Scanner** | Camera viewfinder + animated scan line + status text ("Point at a barcode…") |
| **Result** | Product image, name, brand, status banner (DANGER/WARNING/SAFE), matched allergens list, ingredients text |
| **History** | Stats header (total / safe / warning / danger counts) + scrollable list of past scans; newest first |

### Error card (appears in result screen slot)

Shown for: product not found, camera permission denied, network offline, API timeout.

- Icon + heading (e.g. "Product Not Found")
- One-line human-readable explanation
- "Try Again" button that re-invokes the failed operation

---

## Styles (style.css)

### CSS custom properties

```css
:root {
  --color-safe:    #16a34a;
  --color-warning: #ca8a04;
  --color-danger:  #dc2626;
  --color-brand:   #16a34a;
}
```

### Scan line animation

A 2px red `div` inside the viewfinder, animated `top: 0% → 100%`, 2s duration, `ease-in-out`, `infinite alternate`.

### Other styles

- Smooth screen fade transitions (opacity + slight translateY)
- Result banners: full-width colored bar with bold text
- Bottom nav accounts for iOS safe area insets (`padding-bottom: env(safe-area-inset-bottom)`)
- Dark mode support via Tailwind `dark:` class strategy (`class="dark"` on `<html>`)

---

## manifest.json

```json
{
  "name": "AllergyGuard",
  "short_name": "AllergyGuard",
  "theme_color": "#16a34a",
  "background_color": "#ffffff",
  "display": "standalone",
  "start_url": "/",
  "scope": "/"
}
```

> **Note:** `start_url` and `scope` must be updated to match the actual GitHub Pages subpath (e.g. `/AllergyGuard/`) before publishing.

---

## Service Worker (service-worker.js)

- Cache name: `allergyguard-v1`
- **Cache-first** for all static assets (HTML, CSS, JS, manifest)
- **Network-first** for all requests to `*.openfoodfacts.org`; falls back to cache if offline
- On `install`: pre-cache all static assets
- On `activate`: delete caches with names other than `allergyguard-v1`

---

## PWA & Deployment Notes

- All asset paths use relative URLs (`./modules/profile.js`, not `/modules/profile.js`) for GitHub Pages subpath compatibility
- `assets/icons/icon-192.png` and `icon-512.png` are referenced in the manifest but not generated — must be added before publishing
- Add `.superpowers/` to `.gitignore`

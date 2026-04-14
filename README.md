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

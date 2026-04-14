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
  currentScreen = 'result';
  showScreen('result');

  const profile = loadProfile();

  try {
    const product  = await fetchProduct(barcode);
    const analysis = check(product, profile);

    appendHistory({
      id:               String(Date.now()),
      barcode,
      productName:      product.product_name  || 'Unknown',
      brand:            product.brands        || '',
      status:           analysis.status,
      matchedAllergens: analysis.matchedAllergens,
      timestamp:        Date.now(),
      imageUrl:         product.image_url     || '',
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
    currentScreen = 'result';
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

  // Clone to strip old listeners — do this BEFORE defining addCustom
  const newInput  = input?.cloneNode(true);
  const newAddBtn = addBtn?.cloneNode(true);
  input?.parentNode?.replaceChild(newInput,  input);
  addBtn?.parentNode?.replaceChild(newAddBtn, addBtn);

  function addCustom() {
    const val = newInput?.value.trim().toLowerCase();
    if (!val) return;
    const profile = loadProfile();
    if (!profile.customAllergens.includes(val)) {
      profile.customAllergens.push(val);
      saveProfile(profile);
      renderCustomChips(profile.customAllergens);
    }
    if (newInput) newInput.value = '';
  }

  newAddBtn?.addEventListener('click', addCustom);
  newInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') addCustom(); });

  // Clone chips to strip old click listeners
  const chipsEl  = document.getElementById('custom-chips');
  const newChips = chipsEl?.cloneNode(true);
  chipsEl?.parentNode?.replaceChild(newChips, chipsEl);

  newChips?.addEventListener('click', (e) => {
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
    showResult(  // showResult calls showScreen('result') internally
      {
        product_name:     entry.productName,
        brands:           entry.brand,
        image_url:        entry.imageUrl,
        ingredients_text: '',
      },
      {
        status:           entry.status,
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

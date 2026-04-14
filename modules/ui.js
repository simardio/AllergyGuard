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

  // Clone to strip any previously attached change listeners
  const fresh = container.cloneNode(false);
  container.replaceWith(fresh);

  fresh.innerHTML = allergenList.map((allergen) => `
    <label class="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-gray-800 cursor-pointer select-none">
      <input
        type="checkbox"
        class="w-5 h-5 rounded accent-green-600 cursor-pointer"
        data-allergen="${escapeHtml(allergen)}"
        ${profile.allergens.includes(allergen) ? 'checked' : ''}>
      <span class="capitalize text-gray-800 dark:text-gray-200 text-sm font-medium">${escapeHtml(allergen)}</span>
    </label>
  `).join('');

  fresh.addEventListener('change', () => {
    const checked = [...fresh.querySelectorAll('input:checked')].map((el) => el.dataset.allergen);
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
        <p class="text-2xl font-bold text-gray-900 dark:text-white">${Number(history.length)}</p>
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
        ${escapeHtml(item.status ?? '')}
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
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

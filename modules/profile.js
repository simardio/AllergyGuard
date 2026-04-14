// modules/profile.js

const PROFILE_KEY = 'allergyguard_profile';
const HISTORY_KEY = 'allergyguard_history';
const HISTORY_MAX = 50;

/** @returns {{ allergens: string[], customAllergens: string[] }} */
export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { allergens: [], customAllergens: [] };
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    return { allergens: [], customAllergens: [] };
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
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    return [];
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

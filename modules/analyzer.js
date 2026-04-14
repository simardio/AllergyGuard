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
 *   matchedAllergens entries are bare allergen names for confirmed matches,
 *   and "allergen (traces)" strings for trace-only matches.
 */
export function check(product, profile) {
  const { allergens = [], customAllergens = [] } = profile;

  const allergenTags    = (product.allergens_tags  || []).map(normalizeTag);
  const tracesTags      = (product.traces_tags      || []).map(normalizeTag);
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

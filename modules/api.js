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

// modules/scanner.js
// Owns the ZXing camera lifecycle. No imports from other app modules.

let reader = null;
let scanning = false;

/**
 * Start the barcode scanner.
 *
 * Uses decodeFromConstraints so getUserMedia is called directly, triggering
 * the browser's camera permission prompt on first use. The previous approach
 * (listVideoInputDevices → decodeFromVideoDevice) called enumerateDevices first,
 * which returns an empty list before permission is granted, causing "No camera
 * found" to fire without the user ever seeing a permission prompt.
 *
 * @param {function} onDecode   - Called with the decoded string when a barcode is found
 * @param {function} onStatus   - Called with a status string for the UI label
 * @throws {Error} with .type = 'camera' if permission is denied or no camera found
 */
export async function startScanner(onDecode, onStatus) {
  if (scanning) return;

  const videoEl = document.getElementById('scanner-video');
  if (!videoEl) throw new Error('Missing #scanner-video element');

  if (!window.ZXing) {
    const e = new Error('ZXing library not loaded');
    e.type = 'camera';
    throw e;
  }

  onStatus('Starting camera…');

  reader = new window.ZXing.BrowserMultiFormatReader();
  scanning = true;
  onStatus('Point at a barcode…');

  try {
    await reader.decodeFromConstraints(
      { video: { facingMode: { ideal: 'environment' } } },
      videoEl,
      (result, err) => {
        if (result && scanning) {
          scanning = false;
          reader.reset();
          reader = null;
          onDecode(result.getText());
        }
        // ZXing fires err on every frame that has no barcode — ignore these
      }
    );
  } catch (err) {
    scanning = false;
    reader = null;
    const e = new Error('Camera error');
    e.type = 'camera';
    throw e;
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

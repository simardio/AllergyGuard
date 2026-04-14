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

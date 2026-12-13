/** True when this browser can draw the 3D board; kept apart so the check doesn't pull in Three.js. */
export function webglAvailable(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

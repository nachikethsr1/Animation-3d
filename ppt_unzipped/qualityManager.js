/**
 * THE LIVING PLANET — qualityManager.js
 * One-time device capability detection. Every scene and the renderer
 * read the same cached tier so quality decisions are consistent:
 *   high   → desktop, full DPR 2, 2048 shadows, full particle counts
 *   medium → mobile / modest hardware, DPR 1.5, 1024 shadows, ~65%
 *   low    → weak GPU / ≤3 cores / ≤2 GB, DPR 1, 1024 shadows, ~40%
 */
let _cached = null;

export function detectQuality(gl = null) {
  if (_cached) return _cached;

  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 820;
  const mobile = coarse && small;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;

  let gpu = '';
  try {
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    }
  } catch (e) { /* privacy-blocked — fall back to heuristics */ }

  const weakGPU = /Mali-4|Mali-T[0-6]|Adreno \(TM\) [123]|PowerVR|Intel\(R\) HD Graphics [34]|SwiftShader|llvmpipe/i.test(gpu);

  let tier = 'high';
  if (weakGPU || cores <= 3 || mem <= 2) tier = 'low';
  else if (mobile || cores <= 4 || mem <= 4) tier = 'medium';

  _cached = {
    tier,
    mobile,
    dpr: tier === 'low' ? 1
      : tier === 'medium' ? Math.min(window.devicePixelRatio || 1, 1.5)
      : Math.min(window.devicePixelRatio || 1, 2),
    shadowMapSize: tier === 'high' ? 2048 : 1024,
    foliageScale: tier === 'high' ? 1 : tier === 'medium' ? 0.65 : 0.4,
    particleScale: tier === 'high' ? 1 : tier === 'medium' ? 0.6 : 0.35,
  };
  return _cached;
}

export function getQuality() {
  return _cached || detectQuality(null);
}

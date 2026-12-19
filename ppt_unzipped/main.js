/**
 * THE LIVING PLANET — main.js
 * Entry point. Boots the App and exposes a debug handle.
 *
 * Everything else lives in the other root modules:
 *   app.js                    → App class, wires the systems together
 *   renderer.js               → WebGLRenderer, camera, resize, tone mapping
 *   sceneManager.js           → active scene lifecycle + transitions
 *   presentationController.js → step machine + deterministic TAP handling
 *   inputController.js        → mouse / touch / keyboard
 *   audioManager.js           → Web Audio (synthesised only, no files)
 *   animationDirector.js      → GSAP timelines + delta-time loops
 *   animationHelpers.js       → small reusable animation utilities
 *   openingScene.js           → START → forest → mountain dissolve → EXPLORE
 *   energyFlowScene.js        → Scene 1
 *   geographyScene.js         → Scene 2
 *   biomesScene.js            → Scene 3
 *   forestModel.js, mountainModel.js, plantModels.js,
 *   deerModel.js, tigerModel.js, dinosaurModel.js,
 *   indiaMap.js, beeModel.js, birdModel.js, humanActivityModels.js
 *                             → procedural low-poly 3D models
 */

import { App } from './app.js';

function boot() {
  try {
    const app = new App();
    app.start();

    // Debug handle only — never rendered for the audience.
    window.__livingPlanet = app;
  } catch (err) {
    console.error('[The Living Planet] Failed to boot:', err);
    showFatalError(err);
  }
}

function showFatalError(err) {
  const box = document.createElement('div');
  box.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:9999',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'background:#000',
    'color:#fff',
    'padding:32px',
    'text-align:center',
    'font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif',
    'font-size:16px',
    'line-height:1.5',
    'white-space:pre-wrap'
  ].join(';');

  const message = err && err.message ? err.message : String(err);
  box.textContent = `THE LIVING PLANET failed to start.\n\n${message}`;
  document.body.appendChild(box);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
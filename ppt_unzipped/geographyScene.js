/**
 * Geography scene adapter for the preserved Gemini India map and biodiversity
 * triptych. The source scenes share the application's renderer and frame loop.
 */
import { createIndiaMapExperience } from './indiaMapScene.js';
import { createRegionalBiodiversity } from './regionalBiodiversity.js';
import { delay } from './animationHelpers.js';

export class GeographyScene {
  constructor({ renderer }) {
    this.renderer = renderer;
    this.map = null;
    this.regions = null;
    this.overlay = null;
    this.mode = 'map';
    this._disposed = false;
  }

  async enter() {
    this._disposed = false;
    this.mode = 'map';
    this.map = createIndiaMapExperience();
    this.renderer.setViewportViews([{ scene: this.map.scene, camera: this.map.camera }]);
  }

  async playStep(stepId) {
    if (this._disposed) return;
    switch (stepId) {
      case 'SHOW_INDIA_MAP':
        this.mode = 'map';
        this.map?.reset();
        this.renderer.setViewportViews([{ scene: this.map.scene, camera: this.map.camera }]);
        return delay(2300);
      case 'HIGHLIGHT_LADAKH':
        this.map?.focusRegion('ladakh');
        return delay(1500);
      case 'HIGHLIGHT_ODISHA':
        this.map?.focusRegion('odisha');
        return delay(1500);
      case 'HIGHLIGHT_KERALA':
        this.map?.focusRegion('kerala');
        return delay(1500);
      case 'SHOW_REGION_COMPARISON':
        this.mode = 'regions';
        this.map?.reset();
        this.regions ??= createRegionalBiodiversity();
        this.renderer.setViewportViews(this.regions.views);
        this._showRegionLabels();
        return delay(1200);
      default:
        console.warn(`[GeographyScene] Unknown presentation step "${stepId}".`);
    }
  }

  _showRegionLabels() {
    if (this.overlay) return;
    const overlay = document.createElement('div');
    overlay.className = 'geography-region-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    const names = [
      ['LADAKH', 'COLD HIMALAYAN RANGE'],
      ['ODISHA', 'WETLAND & MONSOON FOREST'],
      ['KERALA', 'TROPICAL RAINFOREST'],
    ];
    for (const [title, subtitle] of names) {
      const panel = document.createElement('div');
      panel.className = 'geography-region-label';
      const heading = document.createElement('span');
      heading.textContent = title;
      const detail = document.createElement('small');
      detail.textContent = subtitle;
      panel.append(heading, detail);
      overlay.appendChild(panel);
    }
    const dividers = document.createElement('div');
    dividers.className = 'region-panel-dividers';
    dividers.setAttribute('aria-hidden', 'true');
    dividers.append(document.createElement('span'), document.createElement('span'));
    overlay.appendChild(dividers);
    const stage = this.renderer.canvas?.parentElement || document.body;
    stage.appendChild(overlay);
    this.overlay = overlay;
  }

  update(dt) {
    if (this._disposed) return;
    if (this.mode === 'regions') this.regions?.update(dt);
    else this.map?.update(dt);
  }

  async exit() {
    if (this._disposed) return;
    this._disposed = true;
    this.renderer.setViewportViews(null);
    this.overlay?.remove();
    this.overlay = null;
    this.map?.dispose();
    this.map = null;
    this.regions?.dispose();
    this.regions = null;
  }

  dispose() {}
}

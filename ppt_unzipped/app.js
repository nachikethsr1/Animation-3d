/**
 * THE LIVING PLANET — app.js
 * The orchestrator. Creates the Renderer / SceneManager / AudioManager /
 * InputController / PresentationController, registers the four scenes,
 * and wires the DOM buttons (START, EXPLORE, TAP, mute, replay, fullscreen).
 *
 * Also exposes the HUD API that PresentationController and scenes call into:
 *   showHUD() / hideHUD()
 *   setSceneTitle(text) / setProgress(fraction, label)
 *   setTapVisible(bool) / setTapEnabled(bool)
 *   showStartScreen() / hideStartScreen()
 *   showExploreScreen() / hideExploreScreen()
 *   getFlash() / setFlashColor(color) / setFlashOpacity(alpha)
 */

import { Renderer } from './renderer.js';
import { SceneManager } from './sceneManager.js';
import { PresentationController } from './presentationController.js';
import { InputController } from './inputController.js';
import { AudioManager } from './audioManager.js';

import { OpeningScene } from './openingScene.js';
import { EnergyFlowScene } from './energyFlowScene.js';
import { GeographyScene } from './geographyScene.js';
import { BiomesScene } from './biomesScene.js';

export class App {
  constructor() {
    this._cacheDOM();
    this._setupSystems();
    this._registerScenes();
    this._wireUI();
  }

  // ── Boot ────────────────────────────────────────────────

  _cacheDOM() {
    const $ = (id) => document.getElementById(id);
    this.dom = {
      canvas:        $('scene-canvas'),
      startScreen:   $('start-screen'),
      exploreScreen: $('explore-screen'),
      btnStart:      $('btn-start'),
      btnExplore:    $('btn-explore'),
      btnTap:        $('btn-tap'),
      btnMute:       $('btn-mute'),
      btnReplay:     $('btn-replay'),
      btnFullscreen: $('btn-fullscreen'),
      iconMute:      $('icon-mute'),
      flash:         $('flash-overlay'),
      hudTitle:      $('hud-title'),
      hudProgress:   $('hud-progress'),
      hudControls:   $('hud-controls'),
      sceneTitleText:$('scene-title-text'),
      progressFill:  $('progress-fill'),
      progressLabel: $('progress-label'),
    };
  }

  _setupSystems() {
    this.renderer = new Renderer(this.dom.canvas);
    this.sceneManager = new SceneManager(this.renderer);
    this.audioManager = new AudioManager();
    this.inputController = new InputController();

    this.presentationController = new PresentationController({
      app: this,
      sceneManager: this.sceneManager,
      audioManager: this.audioManager,
    });
  }

  _registerScenes() {
    const ctx = {
      app: this,
      renderer: this.renderer,
      sceneManager: this.sceneManager,
      audioManager: this.audioManager,
      controller: this.presentationController,
    };

    this.sceneManager.register('opening',    new OpeningScene(ctx));
    this.sceneManager.register('energyFlow', new EnergyFlowScene(ctx));
    this.sceneManager.register('geography',  new GeographyScene(ctx));
    this.sceneManager.register('biomes',     new BiomesScene(ctx));
  }

  _wireUI() {
    // START — first user gesture; also unlocks Web Audio
    this.dom.btnStart.addEventListener('click', () => {
      this.audioManager.unlock();
      this.presentationController.startPresentation();
    });

    // EXPLORE — after mountain disappearance
    this.dom.btnExplore.addEventListener('click', () => {
      this.presentationController.explore();
    });

    // Persistent TAP button
    this.dom.btnTap.addEventListener('click', () => this._tryTap());

    // Utility buttons
    this.dom.btnMute.addEventListener('click',       () => this.toggleMute());
    this.dom.btnReplay.addEventListener('click',     () => this.replay());
    this.dom.btnFullscreen.addEventListener('click', () => this.toggleFullscreen());

    // Keyboard / touch routed through InputController → same handlers
    this.inputController.on('tap',        () => this._tryTap());
    this.inputController.on('replay',     () => this.replay());
    this.inputController.on('mute',       () => this.toggleMute());
    this.inputController.on('fullscreen', () => this.toggleFullscreen());
  }

  /**
   * One TAP = exactly one step. If the TAP button is hidden (start/explore
   * screens) or disabled (mid-transition), silently ignore.
   */
  _tryTap() {
    const tap = this.dom.btnTap;
    if (tap.classList.contains('hidden')) return;
    if (tap.disabled || tap.classList.contains('is-disabled')) return;
    this.presentationController.tap();
  }

  // ── Lifecycle ───────────────────────────────────────────

  start() {
    // Start the render loop. Initial visual state = HTML overlay
    // (black screen + START button) covering an empty canvas.
    // HUD is hidden; PresentationController will reveal it after EXPLORE.
    this.hideHUD();
    this.sceneManager.start();
  }

  // ── Controls (from buttons or keyboard) ─────────────────

  toggleMute() {
    const muted = this.audioManager.toggleMute();
    if (this.dom.iconMute) {
      this.dom.iconMute.textContent = muted ? '🔇' : '🔊';
    }
  }

  replay() {
    this.presentationController.replay();
  }

  toggleFullscreen() {
    const doc = document;
    const el = doc.documentElement;
    if (!doc.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      doc.exitFullscreen?.().catch(() => {});
    }
  }

  // ── HUD API (called by PresentationController & scenes) ─

  showHUD() {
    this.dom.hudTitle.classList.remove('hidden');
    this.dom.hudProgress.classList.remove('hidden');
    this.dom.hudControls.classList.remove('hidden');
  }

  hideHUD() {
    this.dom.hudTitle.classList.add('hidden');
    this.dom.hudProgress.classList.add('hidden');
    this.dom.hudControls.classList.add('hidden');
  }

  setSceneTitle(title) {
    this.dom.sceneTitleText.textContent = title || '';
  }

  setProgress(fraction, label = '') {
    const f = Math.max(0, Math.min(1, fraction));
    this.dom.progressFill.style.width = `${Math.round(f * 100)}%`;
    this.dom.progressLabel.textContent = label;
  }

  setTapVisible(visible) {
    this.dom.btnTap.classList.toggle('hidden', !visible);
  }

  setTapEnabled(enabled) {
    this.dom.btnTap.disabled = !enabled;
    this.dom.btnTap.classList.toggle('is-disabled', !enabled);
  }

  showStartScreen()   { this.dom.startScreen.classList.remove('hidden'); }
  hideStartScreen()   { this.dom.startScreen.classList.add('hidden'); }
  showExploreScreen() { this.dom.exploreScreen.classList.remove('hidden'); }
  hideExploreScreen() { this.dom.exploreScreen.classList.add('hidden'); }

  // ── Flash overlay (transitions) ─────────────────────────
  // GSAP animates opacity on the returned element. Caller sets the
  // colour first (white for START→forest, black for EXPLORE→Scene 1).

  getFlash()               { return this.dom.flash; }
  setFlashColor(color)     { this.dom.flash.style.background = color; }
  setFlashOpacity(opacity) {
    this.dom.flash.style.opacity = String(Math.max(0, Math.min(1, opacity)));
  }
}
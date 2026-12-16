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
import gsap from 'gsap';

const ICON_SOUND = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.2 6a9 9 0 0 1 0 12"/></svg>';
const ICON_MUTED = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19V5Z"/><path d="m16 9 5 6"/><path d="m21 9-5 6"/></svg>';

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
      this.dom.iconMute.innerHTML = muted ? ICON_MUTED : ICON_SOUND;
    }
    this.dom.btnMute.setAttribute('aria-pressed', String(muted));
    this.dom.btnMute.title = muted ? 'Unmute (M)' : 'Mute (M)';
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
    const els = [this.dom.hudTitle, this.dom.hudProgress, this.dom.hudControls];
    for (const el of els) el.classList.remove('hidden');
    gsap.fromTo(
      els,
      { y: -18, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.7,
        ease: 'back.out(1.6)',
        stagger: 0.08,
        overwrite: 'auto',
        clearProps: 'transform',
      }
    );
  }
  hideHUD() {
    const els = [this.dom.hudTitle, this.dom.hudProgress, this.dom.hudControls];
    gsap.killTweensOf(els);
    for (const el of els) el.classList.add('hidden');
  }

  setSceneTitle(title) {
    const el = this.dom.sceneTitleText;
    const next = title || '';
    if (el.textContent === next) return;
    gsap.killTweensOf(el);
    if (!el.textContent) {
      el.textContent = next;
      gsap.fromTo(el, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' });
      return;
    }
    gsap.to(el, {
      opacity: 0,
      y: -8,
      duration: 0.22,
      ease: 'power2.in',
      onComplete: () => {
        el.textContent = next;
        gsap.fromTo(el, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' });
      },
    });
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
/**
 * THE LIVING PLANET — app.js
 * The orchestrator. Creates the Renderer / SceneManager / AudioManager /
 * InputController / PresentationController, registers the opening prelude and
 * two approved scenes, and wires the existing presentation controls.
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
import { setAnimationPaused } from './animationHelpers.js';
import { gsap } from 'gsap';

const ICON_SOUND = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.2 6a9 9 0 0 1 0 12"/></svg>';
const ICON_MUTED = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.5 9H3v6h3.5L11 19V5Z"/><path d="m16 9 5 6"/><path d="m21 9-5 6"/></svg>';

export class App {
  constructor() {
    this._cacheDOM();
    this._setupSystems();
    this._registerScenes();
    this._wireUI();
    this._initFeedback();
    this._initVisibility();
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
      btnPrevious:   $('btn-previous'),
      btnMute:       $('btn-mute'),
      btnPause:      $('btn-pause'),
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
      progressDots:  $('progress-dots'),
      kbdHint:       $('kbd-hint'),
      screenReader:  $('screen-reader-announcements'),
      toastRegion:   $('toast-region'),
      canvasContainer: $('canvas-container'),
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
    this.dom.btnTap.addEventListener('click', (e) => this._tryTap(e));

    // Utility buttons
    this.dom.btnPrevious.addEventListener('click',   () => { if (!this._userPaused) this.presentationController.previous(); });
    this.dom.btnMute.addEventListener('click',       () => this.toggleMute());
    this.dom.btnPause.addEventListener('click',      () => this.togglePause());
    this.dom.btnReplay.addEventListener('click',     () => this.replay());
    this.dom.btnFullscreen.addEventListener('click', () => this.toggleFullscreen());

    // Keyboard / touch routed through InputController → same handlers
    this.inputController.on('tap',        () => this._tryTap());
    this.inputController.on('previous',   () => { if (!this._userPaused) this.presentationController.previous(); });
    this.inputController.on('replay',     () => this.replay());
    this.inputController.on('pause',      () => this.togglePause());
    this.inputController.on('mute',       () => this.toggleMute());
    this.inputController.on('fullscreen', () => this.toggleFullscreen());
  }

  /**
   * One TAP = exactly one step. If the TAP button is hidden (start/explore
   * screens) or disabled (mid-transition), silently ignore.
   */
  _tryTap(e) {
    if (this._userPaused) return;
    const tap = this.dom.btnTap;
    if (tap.classList.contains('hidden')) return;
    if (tap.disabled || tap.classList.contains('is-disabled')) return;

    // Perceptible feedback: ripple + haptic + soft thock + spring return
    this._hideKbdHint();
    this._spawnRipple(tap, e);
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (err) {} }
    this.audioManager.play('tapClick');
    gsap.fromTo(tap, { scale: 0.95 }, {
      scale: 1,
      duration: 0.5,
      ease: 'back.out(3)',
      overwrite: 'auto',
      onStart: () => { tap.style.transition = 'none'; },
      clearProps: 'transform,transition',
    });

    this.presentationController.tap();
  }

  // ── Lifecycle ───────────────────────────────────────────

  start() {
    // Start rendering only while the page is visible. A hidden page will
    // start automatically when its visibilitychange event resumes it.
    this.hideHUD();
    this._appStarted = true;
    if (document.hidden) {
      if (!this._visibilityPaused) this._handleVisibilityChange();
    } else {
      this.sceneManager.start();
    }
    this.announce('The Living Planet presentation. Select Start to begin. When TAP is active, use Space or Right Arrow to advance; Left Arrow goes back one step or scene, P pauses or resumes, R replays the current scene, M toggles mute, and F toggles fullscreen.');
  }

  // ── Controls (from buttons or keyboard) ─────────────────

  toggleMute() {
    const muted = this.audioManager.toggleMute();
    if (this.dom.iconMute) {
      this.dom.iconMute.innerHTML = muted ? ICON_MUTED : ICON_SOUND;
    }
    this.dom.btnMute.setAttribute('aria-pressed', String(muted));
    this.dom.btnMute.title = muted ? 'Unmute (M)' : 'Mute (M)';
    this.announce(muted ? 'Audio muted.' : 'Audio unmuted.');
  }

  togglePause() {
    this._userPaused = !this._userPaused;
    const button = this.dom.btnPause;
    button.setAttribute('aria-pressed', String(this._userPaused));
    button.setAttribute('aria-label', this._userPaused ? 'Resume presentation (P)' : 'Pause presentation (P)');
    button.title = this._userPaused ? 'Resume (P)' : 'Pause (P)';
    button.textContent = this._userPaused ? '▶' : 'Ⅱ';
    if (this._userPaused) {
      setAnimationPaused(true);
      this.sceneManager.stop();
      gsap.globalTimeline.pause();
      this.audioManager.suspend();
      this.announce('Presentation paused. Press P or activate Resume to continue.');
    } else {
      const shouldRemainPaused = this._visibilityPaused || document.hidden;
      setAnimationPaused(shouldRemainPaused);
      if (!shouldRemainPaused) {
        gsap.globalTimeline.resume();
        this.audioManager.resume();
        if (this._appStarted) this.sceneManager.start();
      }
      this.announce('Presentation resumed.');
    }
  }

  replay() {
    if (!this._userPaused) this.presentationController.replay();
  }

  toggleFullscreen() {
    const doc = document;
    const el = doc.documentElement;
    const active = this._getFullscreenElement();
    const request = el.requestFullscreen || el.webkitRequestFullscreen || el.webkitRequestFullScreen;
    const exit = doc.exitFullscreen || doc.webkitExitFullscreen || doc.webkitCancelFullScreen;

    try {
      const result = active
        ? (exit ? exit.call(doc) : null)
        : (request ? request.call(el) : null);
      if (!request && !active || active && !exit) {
        this.showToast('Fullscreen is not supported by this browser.');
        return;
      }
      if (result && typeof result.catch === 'function') {
        result.catch(() => this.showToast('Fullscreen could not be enabled.'));
      }
    } catch (err) {
      this.showToast('Fullscreen could not be enabled.');
    }
  }

  _getFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement ||
      document.webkitCurrentFullScreenElement || null;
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

  setProgress(fraction, label = '', totalSteps = 0, stepIndex = 0) {
    const f = Math.max(0, Math.min(1, fraction));
    this.dom.progressFill.style.width = `${Math.round(f * 100)}%`;

    // Measured pace → honest per-scene time estimate for the presenter
    const clock = this._stepClock;
    const now = performance.now();
    if (totalSteps !== clock.total || stepIndex === 0) {
      clock.total = totalSteps;
      clock.durations = [];
      clock.lastAt = now;
    } else if (stepIndex > clock.step && clock.lastAt) {
      clock.durations.push(now - clock.lastAt);
      clock.lastAt = now;
    }
    clock.step = stepIndex;

    let text = label;
    if (totalSteps > 0 && stepIndex < totalSteps) {
      const avg = clock.durations.length
        ? clock.durations.reduce((a, b) => a + b, 0) / clock.durations.length
        : 6000;
      const remain = Math.max(1, Math.round((avg * (totalSteps - stepIndex)) / 1000));
      text += ` · ~${remain}s`;
    }
    this.dom.progressLabel.textContent = text;
    this._renderDots(totalSteps, stepIndex);
  }

  setTapVisible(visible) {
    const tap = this.dom.btnTap;
    const wasHidden = tap.classList.contains('hidden');
    tap.classList.toggle('hidden', !visible);
    if (visible && wasHidden) this._pulseTapReady();
    if (!visible) this._hideKbdHint();
  }
  setTapEnabled(enabled) {
    const tap = this.dom.btnTap;
    const wasDisabled = tap.disabled;
    tap.disabled = !enabled;
    tap.classList.toggle('is-disabled', !enabled);
    if (enabled && wasDisabled) this._pulseTapReady();
    if (!enabled) this._hideKbdHint();
    else this._resetIdleTimer();
  }

  showStartScreen()   { this.dom.startScreen.classList.remove('hidden'); }
  hideStartScreen()   { this.dom.startScreen.classList.add('hidden'); }
  showExploreScreen() { this.dom.exploreScreen.classList.remove('hidden'); }
  hideExploreScreen() { this.dom.exploreScreen.classList.add('hidden'); }

  announce(message) {
    const region = this.dom.screenReader;
    if (!region || !message) return;
    region.textContent = '';
    requestAnimationFrame(() => { region.textContent = message; });
  }

  showToast(message, duration = 5000) {
    const region = this.dom.toastRegion;
    if (!region) return;
    clearTimeout(this._toastTimer);
    region.classList.add('visible');
    region.textContent = '';
    requestAnimationFrame(() => { region.textContent = message; });
    this._toastTimer = setTimeout(() => {
      region.classList.remove('visible');
      this._toastTimer = setTimeout(() => { region.textContent = ''; }, 250);
    }, duration);
  }

  // ── Flash overlay (transitions) ─────────────────────────
  // GSAP animates opacity on the returned element. Caller sets the
  // colour first (white for START→forest, black for EXPLORE→Scene 1).

  // ── Phase 3: feedback systems ───────────────────────────
  _initFeedback() {
    this._idleDelay = 4000;
    this._idleTimer = null;
    this._hintAllowed = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    this._stepClock = { total: 0, step: 0, lastAt: 0, durations: [] };

    const activity = () => this._onActivity();
    window.addEventListener('pointerdown', activity, { passive: true });
    window.addEventListener('keydown', activity);

    this._syncFullscreenIcon();
    document.addEventListener('fullscreenchange', () => this._syncFullscreenIcon());
    document.addEventListener('webkitfullscreenchange', () => this._syncFullscreenIcon());
  }

  _initVisibility() {
    this._appStarted = false;
    this._visibilityPaused = false;
    this._userPaused = false;
    this._handleVisibilityChange = () => {
      if (document.hidden) {
        if (this._visibilityPaused) return;
        this._visibilityPaused = true;
        setAnimationPaused(true);
        this.sceneManager.stop();
        gsap.globalTimeline.pause();
        this.audioManager.suspend();
        return;
      }
      if (!this._visibilityPaused) return;
      this._visibilityPaused = false;
      if (this._userPaused) return;
      setAnimationPaused(false);
      gsap.globalTimeline.resume();
      this.audioManager.resume();
      if (this._appStarted) this.sceneManager.start();
    };
    document.addEventListener('visibilitychange', this._handleVisibilityChange);
    if (document.hidden) this._handleVisibilityChange();
  }

  _onActivity() {
    this._hideKbdHint();
    this._resetIdleTimer();
  }

  _resetIdleTimer() {
    if (this._idleTimer) clearTimeout(this._idleTimer);
    if (!this._hintAllowed) return;
    this._idleTimer = setTimeout(() => this._showKbdHint(), this._idleDelay);
  }

  _showKbdHint() {
    const tap = this.dom.btnTap;
    if (tap.classList.contains('hidden') || tap.disabled) return;
    this.dom.kbdHint?.classList.add('visible');
  }

  _hideKbdHint() {
    this.dom.kbdHint?.classList.remove('visible');
  }

  _spawnRipple(btn, e) {
    const rect = btn.getBoundingClientRect();
    const x = (e && typeof e.clientX === 'number') ? e.clientX - rect.left : rect.width / 2;
    const y = (e && typeof e.clientY === 'number') ? e.clientY - rect.top : rect.height / 2;
    const size = Math.max(rect.width, rect.height) * 2.2;
    const r = document.createElement('span');
    r.className = 'tap-ripple';
    r.style.width = r.style.height = `${size}px`;
    r.style.left = `${x - size / 2}px`;
    r.style.top = `${y - size / 2}px`;
    btn.appendChild(r);
    r.addEventListener('animationend', () => r.remove(), { once: true });
  }

  _pulseTapReady() {
    const tap = this.dom.btnTap;
    tap.classList.remove('is-ready');
    void tap.offsetWidth; // restart the pulse animation
    tap.classList.add('is-ready');
    setTimeout(() => tap.classList.remove('is-ready'), 950);
  }

  _renderDots(total, current) {
    const wrap = this.dom.progressDots;
    if (!wrap) return;
    if (total <= 0) { wrap.innerHTML = ''; return; }
    if (wrap.childElementCount !== total) {
      wrap.innerHTML = '';
      for (let i = 0; i < total; i++) {
        const d = document.createElement('span');
        d.className = 'progress-dot';
        wrap.appendChild(d);
      }
    }
    [...wrap.children].forEach((d, i) => {
      d.classList.toggle('done', i < current);
      d.classList.toggle('current', i === current);
    });
  }

  _syncFullscreenIcon() {
    const btn = this.dom.btnFullscreen;
    const span = btn?.querySelector('span');
    if (!span) return;
    const active = !!this._getFullscreenElement();
    const previous = this._fullscreenActive;
    this._fullscreenActive = active;
    const expand = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
    const compress = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/></svg>';
    span.innerHTML = active ? compress : expand;
    btn.setAttribute('aria-pressed', String(active));
    btn.setAttribute('aria-label', active ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)');
    btn.title = active ? 'Exit fullscreen (F)' : 'Fullscreen (F)';
    if (previous !== undefined && previous !== active) {
      this.announce(active ? 'Entered fullscreen.' : 'Exited fullscreen.');
    }
  }

  getFlash()               { return this.dom.flash; }
  setFlashColor(color) {
    const flash = this.dom.flash;
    flash.style.background = color;
    // White light blends additively; black blends like ink over paper.
    flash.style.mixBlendMode =
      (color === '#ffffff' || color === 'white') ? 'screen' :
      (color === '#000000' || color === 'black') ? 'multiply' : 'normal';
  }
  setFlashOpacity(opacity) {
    this.dom.flash.style.opacity = String(Math.max(0, Math.min(1, opacity)));
  }
}
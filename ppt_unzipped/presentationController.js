/**
 * THE LIVING PLANET — presentationController.js
 *
 * The brain. Single source of truth for:
 *   - which scene is active
 *   - which step within that scene
 *   - whether an animation is in progress (busy flag)
 *   - START / EXPLORE / TAP / replay flows
 *
 * Contract with scene modules:
 *   enter(options)     → async, build + reveal the scene
 *   playStep(stepId)   → async, run one named TAP step
 *   exit()             → async, stop timelines & audio
 *   dispose()          → sync,  release geometries/materials
 *   update(dt, t)      → sync,  per-frame animation
 *
 * One TAP = exactly one step. Overlapping taps are ignored.
 * No random behaviour — every transition is deterministic.
 */

import { gsap } from 'gsap';
import { delay } from './animationHelpers.js';

// ── Scene / step flow ───────────────────────────────────────
// Each scene has an ordered list of TAP-driven steps.
// `nextScene` is where the scene goes after its last step completes
// AND the presenter presses TAP one more time.

// The opening mountain sequence remains a prelude, not a numbered chapter.
const OPENING_FLOW = {
  title: null,
  steps: ['MOUNTAIN_DISAPPEAR'],
};

// Only the two approved completed scenes are part of the presentation flow.
const SCENE_FLOW = {
  energyFlow: {
    title: 'ENERGY FLOW',
    steps: [
      'ZOOM_TO_PLANTS',
      'SHOW_DEER',
      'SHOW_TIGER',
      'SHOW_DINOSAUR',
    ],
    nextScene: 'geography',
  },
  geography: {
    title: 'GEOGRAPHICAL REGIONS',
    steps: [
      'SHOW_INDIA_MAP',
      'HIGHLIGHT_LADAKH',
      'HIGHLIGHT_ODISHA',
      'HIGHLIGHT_KERALA',
      'SHOW_REGION_COMPARISON',
    ],
    nextScene: null,
  },
};

const SCENE_KEYS = Object.keys(SCENE_FLOW);

export class PresentationController {
  constructor({ app, sceneManager, audioManager }) {
    this.app = app;
    this.sceneManager = sceneManager;
    this.audioManager = audioManager;

    this.sceneKey = null;   // null = not started yet
    this.stepIndex = 0;
    this.started = false;
    this.ended = false;
    this.busy = false;      // true while an animation is running
  }

  // ── START button ───────────────────────────────────────

  async startPresentation() {
    if (this.started) return;
    this.started = true;
    this.busy = true;

    try {
      // 3-second button expansion → white flash at opacity 1
      await this._playStartExpansion();

      // Build opening scene behind the white flash
      this.sceneKey = 'opening';
      this.stepIndex = 0;
      const ok = await this.sceneManager.switchTo('opening');
      if (!ok) throw new Error('Could not enter opening scene');

      // Fade from white → forest reveal
      await this._fadeFromFlash(2.0);

      // Now the presenter can trigger the mountain disappearance
      this.app.setTapVisible(true);
      this.app.setTapEnabled(true);
      this.app.dom.btnTap.focus({ preventScroll: true });
      this.app.announce('Opening scene ready. Press Space or Right Arrow, or activate TAP, to continue.');
    } catch (err) {
      console.error('[PresentationController] startPresentation failed:', err);
      this._showError('Could not start the opening scene. Select Start to try again.');
      this.app.setFlashOpacity(0);
      this.app.setTapVisible(false);
      this.app.showStartScreen();
      const startButton = this.app.dom.btnStart;
      if (startButton) {
        gsap.set(startButton, { clearProps: 'transform,filter,boxShadow' });
        const label = startButton.querySelector('.btn-label');
        if (label) gsap.set(label, { clearProps: 'opacity' });
      }
      this.started = false;
      this.sceneKey = null;
      this.stepIndex = 0;
    } finally {
      this.busy = false;
    }
  }

  // ── EXPLORE button (after mountain disappears) ─────────

  async explore() {
    if (this.busy) return;
    if (this.sceneKey !== 'opening') return;
    if (this.stepIndex < OPENING_FLOW.steps.length) return; // not ready

    this.busy = true;

    try {
      // 3-second button expansion → black flash at opacity 1
      await this._playExploreExpansion();
      this.app.hideExploreScreen();

      // Switch to Scene 1 behind the black flash
      this.sceneKey = 'energyFlow';
      this.stepIndex = 0;
      const ok = await this.sceneManager.switchTo('energyFlow');
      if (!ok) throw new Error('Could not enter energyFlow scene');

      // Fade from black → Scene 1
      await this._fadeFromFlash(1.4);

      // Reveal HUD + title + progress
      this.app.showHUD();
      this.app.setSceneTitle(SCENE_FLOW.energyFlow.title);
      this._updateProgress();

      // TAP becomes active
      this.app.setTapVisible(true);
      this.app.setTapEnabled(true);
      this.app.dom.btnTap.focus({ preventScroll: true });
      this.app.announce('Energy Flow scene. Step one of four. Press Space or Right Arrow to continue.');
    } catch (err) {
      console.error('[PresentationController] explore failed:', err);
      this._showError('Could not open Energy Flow. Select Explore to retry, or press R to restart.');
      this.sceneKey = 'opening';
      this.stepIndex = OPENING_FLOW.steps.length;
      this.app.hideExploreScreen();
      const exploreButton = this.app.dom.btnExplore;
      if (exploreButton) {
        gsap.set(exploreButton, { clearProps: 'transform,filter,boxShadow' });
        const label = exploreButton.querySelector('.btn-label');
        if (label) gsap.set(label, { clearProps: 'opacity' });
      }
      this.app.setFlashColor('#ffffff');
      this.app.setFlashOpacity(0);
      this.app.showExploreScreen();
      this.app.setTapVisible(false);
      exploreButton?.focus({ preventScroll: true });
    } finally {
      this.busy = false;
    }
  }

  // ── Persistent TAP button ─────────────────────────────

  async tap() {
    if (this.busy) return;
    if (!this.started) return;
    if (this.ended) return;

    const flow = this.sceneKey === 'opening' ? OPENING_FLOW : SCENE_FLOW[this.sceneKey];
    if (!flow) return;

    const scene = this.sceneManager.getActiveScene();
    if (!scene) {
      this._showError('The current scene is unavailable. Press R to restart.');
      return;
    }

    // If all steps in this scene are done, TAP advances to the next scene
    if (this.stepIndex >= flow.steps.length) {
      await this._advanceToNextScene();
      return;
    }

    const stepId = flow.steps[this.stepIndex];
    this.busy = true;
    this.app.setTapEnabled(false);

    let shouldReenableTap = true;

    try {
      await scene.playStep(stepId);
      this.stepIndex++;
      this._updateProgress();

      // Opening special case: the last step triggers EXPLORE
      if (this.sceneKey === 'opening' && this.stepIndex >= flow.steps.length) {
        await this._fadeToWhite(1.0);
        this.app.showExploreScreen();
        this.app.setTapVisible(false);
        // Clear the white flash only after Explore is present underneath it;
        // otherwise the opening sequence strands the button behind white.
        await this._fadeFromFlash(0.9);
        this.app.dom.btnExplore.focus({ preventScroll: true });
        this.app.announce('Opening scene complete. The Explore button is now visible. Activate Explore to continue.');
        shouldReenableTap = false;
      } else {
        const sceneTitle = flow.title || 'Opening scene';
        const readableStep = stepId.toLowerCase().replace(/_/g, ' ');
        this.app.announce(`${sceneTitle}. ${readableStep}. Step ${this.stepIndex} of ${flow.steps.length} complete.`);
      }
    } catch (err) {
      console.error(`[PresentationController] step "${stepId}" failed:`, err);
      this._showError('That step could not finish. Tap again to retry.');
    } finally {
      this.busy = false;
      if (
        shouldReenableTap &&
        !this.app.dom.btnTap.classList.contains('hidden')
      ) {
        this.app.setTapEnabled(true);
      }
    }
  }

  // ── Previous / replay current scene ───────────────────

  previous() {
    if (this.busy || !this.started) return false;

    const flow = this.sceneKey === 'opening' ? OPENING_FLOW : SCENE_FLOW[this.sceneKey];
    if (!flow) return false;

    if (this.stepIndex > 0) {
      return this._rebuildSceneAt(this.sceneKey, this.stepIndex - 1, 'previous');
    }

    const sceneIndex = SCENE_KEYS.indexOf(this.sceneKey);
    if (sceneIndex <= 0) {
      this.app.announce('You are already at the beginning of the presentation.');
      return false;
    }

    const previousKey = SCENE_KEYS[sceneIndex - 1];
    return this._rebuildSceneAt(
      previousKey,
      SCENE_FLOW[previousKey].steps.length,
      'previous'
    );
  }

  replay() {
    if (this.busy || !this.started || (this.sceneKey !== 'opening' && !SCENE_FLOW[this.sceneKey])) return false;
    return this._rebuildSceneAt(this.sceneKey, 0, 'replay');
  }

  async _rebuildSceneAt(sceneKey, completedSteps, action) {
    const flow = sceneKey === 'opening' ? OPENING_FLOW : SCENE_FLOW[sceneKey];
    if (this.busy || !this.started || !flow) return false;

    const targetStep = Math.max(0, Math.min(flow.steps.length, completedSteps));
    this.busy = true;
    this.app.setTapEnabled(false);

    try {
      await this._playSceneTransition();

      this.sceneKey = sceneKey;
      this.stepIndex = 0;
      this.ended = false;
      const ok = await this.sceneManager.switchTo(sceneKey);
      if (!ok) throw new Error(`Could not rebuild scene "${sceneKey}"`);

      const isOpening = sceneKey === 'opening';
      if (isOpening) {
        this.app.hideHUD();
        this.app.setSceneTitle('');
        this.app.hideExploreScreen();
      } else {
        this.app.hideExploreScreen();
        this.app.showHUD();
        this.app.setSceneTitle(flow.title);
        this._updateProgress();
      }

      const scene = this.sceneManager.getActiveScene();
      for (let index = 0; index < targetStep; index++) {
        await scene.playStep(flow.steps[index]);
        this.stepIndex = index + 1;
        if (!isOpening) this._updateProgress();
      }

      await this._fadeFromFlash(isOpening ? 0.9 : 1.0);

      if (isOpening && this.stepIndex >= flow.steps.length) {
        this.app.showExploreScreen();
        this.app.setTapVisible(false);
        this.app.setTapEnabled(false);
        this.app.dom.btnExplore.focus({ preventScroll: true });
      } else {
        this.app.hideExploreScreen();
        this.app.setTapVisible(true);
        this.app.setTapEnabled(true);
        this.app.dom.btnTap.focus({ preventScroll: true });
      }

      const label = flow.title || 'Opening scene';
      this.app.announce(action === 'replay'
        ? `${label} replayed from the beginning.`
        : `${label} restored to step ${this.stepIndex} of ${flow.steps.length}.`);
      return true;
    } catch (err) {
      console.error(`[PresentationController] ${action} failed:`, err);
      this._showError(`Could not ${action} this scene. Try again, or reload the presentation.`);
      this.app.setFlashOpacity(0);
      this.app.setTapVisible(false);
      this.app.setTapEnabled(false);
      this.ended = true;
      return false;
    } finally {
      this.busy = false;
    }
  }

  // ── Internal helpers ───────────────────────────────────

  _showError(message) {
    // The assertive live toast both displays and announces the failure.
    this.app.showToast?.(message);
  }

  _updateProgress() {
    const flow = this.sceneKey === 'opening' ? OPENING_FLOW : SCENE_FLOW[this.sceneKey];
    if (!flow || flow.steps.length === 0) return;
    const frac = this.stepIndex / flow.steps.length;
    this.app.setProgress(
      frac,
      `STEP ${this.stepIndex} / ${flow.steps.length}`,
      flow.steps.length,
      this.stepIndex
    );
  }

  async _advanceToNextScene() {
    const flow = SCENE_FLOW[this.sceneKey];
    const nextKey = flow.nextScene;

    if (!nextKey) {
      // Presentation complete
      this.ended = true;
      this.app.setTapEnabled(false);
      this.app.announce('Presentation complete. Press R to replay this scene, or Left Arrow to go back.');
      return;
    }

    this.busy = true;
    this.app.setTapEnabled(false);

    try {
      // Brief white transition into the next scene
      await this._playSceneTransition();

      this.sceneKey = nextKey;
      this.stepIndex = 0;
      const ok = await this.sceneManager.switchTo(nextKey);
      if (!ok) throw new Error(`Could not enter ${nextKey}`);

      await this._fadeFromFlash(1.4);

      this.app.setSceneTitle(SCENE_FLOW[nextKey].title);
      this._updateProgress();
      this.app.setTapEnabled(true);
      this.app.announce(`${SCENE_FLOW[nextKey].title}. Step one of ${SCENE_FLOW[nextKey].steps.length}.`);
    } catch (err) {
      console.error('[PresentationController] advance failed:', err);
      this._showError(`Could not enter ${SCENE_FLOW[nextKey]?.title || 'the next scene'}. Press R to restart.`);
      this.ended = true;
      this.app.setTapVisible(false);
      this.app.setTapEnabled(false);
      this.app.setFlashOpacity(0);
    } finally {
      this.busy = false;
    }
  }

  // ── Button expansion choreography ──────────────────────

  _playStartExpansion() {
    return new Promise((resolve) => {
      const btn = this.app.dom.btnStart;
      const label = btn.querySelector('.btn-label');
      const flash = this.app.getFlash();

      this.app.setFlashColor('#ffffff');
      this.app.setFlashOpacity(0);

      this.audioManager.play('startRise', { duration: 3 });

      const tl = gsap.timeline({
        onComplete: () => {
          this.app.hideStartScreen();
          resolve();
        },
      });

      // Button continuously expands for exactly 3 seconds
      tl.to(btn, {
        scale: 40,
        filter: 'brightness(2.5) blur(3px)',
        boxShadow: '0 0 120px 60px rgba(255,255,255,1)',
        duration: 3,
        ease: 'power2.in',
      }, 0)
      .to(label, {
        opacity: 0,
        duration: 1.2,
        ease: 'power2.in',
      }, 0.4)
      // White flash fades in over the last 0.8s → hits full white at 3.0s
      .to(flash, {
        opacity: 1,
        duration: 0.8,
        ease: 'power2.in',
      }, 2.2)
      // Soft impact exactly as the flash fills the screen
      .add(() => this.audioManager.play('flashImpact'), 3.0);
    });
  }

  _playExploreExpansion() {
    return new Promise((resolve) => {
      const btn = this.app.dom.btnExplore;
      const label = btn.querySelector('.btn-label');
      const flash = this.app.getFlash();

      this.app.setFlashColor('#000000');
      this.app.setFlashOpacity(0);

      this.audioManager.play('exploreReverse', { duration: 3 });

      const tl = gsap.timeline({
        onComplete: () => resolve(),
      });

      tl.to(btn, {
        scale: 40,
        filter: 'brightness(3) blur(3px)',
        boxShadow: '0 0 120px 60px rgba(0,0,0,1)',
        duration: 3,
        ease: 'power2.in',
      }, 0)
      .to(label, {
        opacity: 0,
        duration: 1.2,
        ease: 'power2.in',
      }, 0.4)
      .to(flash, {
        opacity: 1,
        duration: 0.8,
        ease: 'power2.in',
      }, 2.2);
    });
  }

  _playSceneTransition() {
    return new Promise((resolve) => {
      const flash = this.app.getFlash();
      this.app.setFlashColor('#ffffff');
      this.app.setFlashOpacity(0);
      this.audioManager.play('transition');
      gsap.timeline({ onComplete: () => resolve() })
        .to(flash, { opacity: 1, duration: 0.55, ease: 'power3.in' })
        .to(flash, { opacity: 1, duration: 0.15, ease: 'none' }); // brief hold
    });
  }

  // ── Flash helpers ──────────────────────────────────────

  /** Assumes the flash is currently at opacity 1. Fades it out. */
  _fadeFromFlash(duration = 1.5) {
    return new Promise((resolve) => {
      const flash = this.app.getFlash();
      const stage = this.app.dom.canvasContainer;
      // Cinematic focus-pull: the world resolves from soft to sharp
      // as the flash lifts. Skipped for reduced-motion users.
      if (stage && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        gsap.fromTo(stage, { filter: 'blur(6px)' }, {
          filter: 'blur(0px)',
          duration: duration * 0.7,
          ease: 'power2.out',
          overwrite: 'auto',
          clearProps: 'filter',
        });
      }
      gsap.to(flash, {
        opacity: 0,
        duration,
        ease: 'power3.out',
        overwrite: 'auto',
        onComplete: () => {
          this.app.setFlashOpacity(0);
          resolve();
        },
      });
    });
  }

  /** Assumes the flash is currently at opacity 0. Fades it to white. */
  _fadeToWhite(duration = 1.0) {
    return new Promise((resolve) => {
      const flash = this.app.getFlash();
      this.app.setFlashColor('#ffffff');
      gsap.to(flash, {
        opacity: 1,
        duration,
        ease: 'power2.inOut',
        onComplete: () => resolve(),
      });
    });
  }
}
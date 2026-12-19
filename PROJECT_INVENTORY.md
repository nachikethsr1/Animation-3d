# THE LIVING PLANET — project inventory

Inventory completed before integration edits on 2026-12-16. The repository/archive were then searched for the Gemini standalone source pages and assets; none were present. The table records the existing app as found and notes the integration updates made afterward.

## Repository root

| Path | Contents / role |
|---|---|
| `index.html` | New lightweight root Live Server entry; redirects to the existing app shell in `ppt_unzipped/` rather than embedding a second application page. |
| `Index.html` | Original 9-byte placeholder containing `nothing `; not the app entry and left unchanged. |
| `README.md` | Minimal repository title. |
| `ppt.zip` | Preserved archive of the existing app. Its 30 entries include one `index.html` and the app modules; it contains no Gemini standalone pages/assets. |
| `ppt_unzipped/` | Extracted, runnable presentation. Its `index.html` loads `main.js`. |
| `combined_all_files.txt` | Flattened dump of all 30 tracked app files (27 JS modules, HTML, CSS, and SVG); refreshed after the source edits below. |
| `PROJECT_INVENTORY.md` | This inventory. |

## Existing app entry, controller, renderer, and modules

| Path(s) | Contents / role |
|---|---|
| `ppt_unzipped/index.html`, `main.js` | App HTML shell and JavaScript boot entry. The shell provides an import map for Three.js/GSAP and the one canvas/HUD. |
| `ppt_unzipped/app.js` | App wiring, UI buttons, keyboard/touch event subscriptions, audio, scene registry, lifecycle/visibility handling. |
| `ppt_unzipped/presentationController.js` | START/EXPLORE/TAP flow, ordered scenes, progress, transitions, previous/replay controller operations. |
| `ppt_unzipped/sceneManager.js` | Scene lifecycle and the only central `requestAnimationFrame` loop; calls the active scene's `update(dt, t)`. |
| `ppt_unzipped/renderer.js` | Single `WebGLRenderer`, canvas, root `THREE.Scene`, primary camera, resize handling. Updated to optionally render the three regional cameras into equal-width scissored viewports using the same renderer. |
| `ppt_unzipped/animationDirector.js`, `animationHelpers.js` | GSAP timeline tracking and delta-time helpers. |
| `ppt_unzipped/inputController.js` | Keyboard routing. Space/Right Arrow advance, Left Arrow goes back, R replays the current scene, M mute, F fullscreen. Touch advances through the same TAP button in `app.js`. |
| `ppt_unzipped/audioManager.js` | Shared synthesized audio, ambience, mute, and spatial panning. |
| `ppt_unzipped/openingScene.js` | Existing cinematic forest/mountain opening and camera movement. |
| `ppt_unzipped/forestModel.js`, `mountainModel.js`, `plantModels.js` | Existing procedural opening forest, mountain, plants, and terrain/foliage helpers. The forest terrain is not a recovered prehistoric grassland source. |
| `ppt_unzipped/energyFlowScene.js` | Existing four-tier energy-pyramid scene, labels, plants, deer/tiger/T-Rex reveal, camera transitions, and energy flow. Updated plant/animal positions to use the exposed tier rings and measured animal bounds without replacing model geometry. |
| `ppt_unzipped/deerModel.js`, `tigerModel.js`, `dinosaurModel.js` | Independently importable procedural factories for deer, tiger, and T-Rex (`dinosaurModel.js`). They are the existing app implementations, not recovered Gemini modules. |
| `ppt_unzipped/geographyScene.js`, `indiaMap.js` | Existing inline SVG India map/region labels and three existing Ladakh/Odisha/Keralam dioramas. Updated to use one camera per panel, camera layers for per-panel isolation, responsive viewport widths, and screen-space dividers. |
| `ppt_unzipped/biomesScene.js` | Existing post-geography nature-interactions and human-activities scenes. |
| `ppt_unzipped/beeModel.js`, `birdModel.js`, `humanActivityModels.js` | Other procedural models used by the existing scenes. |
| `ppt_unzipped/contactShadow.js`, `disposeUtils.js`, `qualityManager.js`, `labelFactory.js` | Shared contact shadows, resource cleanup, Android/device quality settings, and cached text labels. |
| `ppt_unzipped/style.css`, `favicon.svg` | App styling and favicon. CSS now includes screen-space panel dividers. |

## Source and asset search

The complete repository and extracted app contain only the original root `Index.html` placeholder and `ppt_unzipped/index.html` as HTML documents. The archive contains only the existing app `index.html`; no T-Rex, tiger, deer, grassland, pyramid, India-map, or regional Gemini source HTML files were found by filename or content search. No `.glb`, `.gltf`, `.obj`, texture, or scene-image assets were found in the repository or archive. The original `ppt.zip` and existing source files were preserved.

The existing app already contains procedural animal modules, a four-tier energy scene, an approximate SVG India map with Ladakh/Odisha/Keralam markers and island/Northeast details, and regional dioramas. These are existing app implementations and cannot be represented as the missing Gemini originals. The existing animal implementations expose walking/grazing/crouch/roar-related updates, but the requested Gemini-specific T-Rex mouth-wind and tiger jump/feeding effects were not found in the available source. The forest opening is not the requested prehistoric-grassland scene.

While the Supabase connector was enabled earlier in the session, a metadata search for scene/model/texture filenames returned one unrelated certificate-background JPG and no requested source/assets. Supabase is currently off, so no additional storage inspection was performed.

## Existing flow and integration status

Before edits, the app used one shared renderer/canvas/root scene, one central scene-manager loop, shared keyboard/touch/audio systems, and async scene lifecycle methods. Its flow was opening → EXPLORE → six energy-pyramid steps → India map → regional dioramas → two existing biomes steps. The pyramid/map/biomes sequence was already registered; the regional comparison originally used only the shared camera.

Changes made without fabricating absent Gemini content:

1. Added root `index.html` as a redirect to the single existing app shell, leaving root `Index.html` untouched.
2. Added three equal-width, isolated region camera viewports in `renderer.js`, with resize updates and restoration to the standard full-canvas camera after geography exits.
3. Added per-region camera layers and screen-space divider overlays in `geographyScene.js`/`style.css`; the three dioramas still use the shared scene, renderer, canvas, and animation loop.
4. Used measured `THREE.Box3` bounds to ground the existing pyramid animals and moved producer plants/animals onto exposed tier surfaces; model geometry and model factories were not replaced.
5. Mapped Left Arrow to previous step/scene and R to replay the current scene in the existing controller; Space/Right, TAP, M, F, and shared audio wiring remain in place.
6. Refreshed `combined_all_files.txt` after source updates.

A browser/device visual check has not yet been performed. See the final report for static/module/runtime checks actually run and remaining source limitations.

/**
 * THE LIVING PLANET — disposeUtils.js
 * Shared-safe GPU cleanup. Disposes geometries, per-instance materials
 * and their textures. Anything marked `userData.shared = true`
 * (module-level materials reused across scenes) is preserved.
 */
export function disposeObject(root) {
  if (!root) return;
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.isInstancedMesh && typeof o.dispose === 'function') o.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (!m || (m.userData && m.userData.shared)) continue;
      for (const key of ['map', 'emissiveMap', 'alphaMap', 'normalMap', 'roughnessMap']) {
        const tex = m[key];
        if (tex && !(tex.userData && tex.userData.shared)) tex.dispose();
      }
      m.dispose();
    }
  });
}

// HK Development Potential: 3D view (three.js 0.170.0, loaded on demand). Adapted from HK Sun Shadow's view3d.js.
// x = east, y = up (m above the site's ground / mean street level), z = south. Neighbouring blocks (LandsD Building, the
// site itself taken as cleared) on the 5 m DTM; the site outline; a see-through envelope from ground to the height limit;
// the podium and tower massing from the calculation.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scaleRing } from './hdp.js';

export function createView(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#e4e9ee');
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 5000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.49;
  scene.add(new THREE.HemisphereLight('#f4f1ea', '#8a8170', 1.5));
  const sun = new THREE.DirectionalLight('#fff4dc', 1.8); sun.position.set(-300, 500, 200); scene.add(sun);
  const mats = {
    city: new THREE.MeshLambertMaterial({ color: '#e6e1d7' }),
    ground: new THREE.MeshLambertMaterial({ color: '#d9d4c8' }),
    env: new THREE.MeshBasicMaterial({ color: '#2f6f9f', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
    envLine: new THREE.LineBasicMaterial({ color: '#2f6f9f' }),
    pod: new THREE.MeshLambertMaterial({ color: '#b9895f' }),
    tower: new THREE.MeshLambertMaterial({ color: '#d4561c' }),
    site: new THREE.LineBasicMaterial({ color: '#c2410c' }),
  };
  let city = null, ref = 0, site = null, groups = [], running = false, raf = 0, key = '';

  const local = (S, R) => R.map(([E, N]) => [E - S.city.E0, N - S.city.N0]);
  function extrude(ring, base, top) {
    const sh = new THREE.Shape(ring.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.3, top - base), bevelEnabled: false });
    g.rotateX(-Math.PI / 2); g.translate(0, base - ref, 0);
    return g;
  }
  function clear() { for (const m of groups) { scene.remove(m); m.geometry && m.geometry.dispose(); } groups = []; }
  function add(m) { scene.add(m); groups.push(m); return m; }
  function buildCity(S) {
    const c = S.city, half = c.half, n = 81, step = (2 * half) / (n - 1), pos = new Float32Array(n * n * 3), idx = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = -half + i * step, y = -half + j * step, k = j * n + i; pos[k * 3] = x; pos[k * 3 + 1] = c.dem.h(c.E0 + x, c.N0 + y) - ref - 0.2; pos[k * 3 + 2] = -y; }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, mats.ground));
    const gs = []; for (const b of c.blds) { try { gs.push(extrude(b.ring, b.base, b.top)); } catch (e) { /* bad ring */ } }
    if (gs.length) { city = new THREE.Mesh(mergeGeometries(gs, false), mats.city); scene.add(city); gs.forEach((x) => x.dispose()); }
  }
  function outline(ring, y, mat) {
    const pts = ring.map(([x, z]) => new THREE.Vector3(x, y, -z)); pts.push(pts[0].clone());
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
  }
  function build(S) {
    clear();
    const r = S.res, I = S.inputs, R = local(S, S.site);
    const g0 = I.ground;
    add(outline(R, g0 - ref + 0.3, mats.site));
    if (!r || !r.ok) return;
    const m = r.mass, envH = m.capH != null ? Math.max(1, m.capH) : Math.max(m.height, I.h);
    add(new THREE.Mesh(extrude(R, g0, g0 + envH), mats.env));
    add(outline(R, g0 + envH - ref, mats.envLine));
    let z = g0;
    if (m.pod && m.pod.floors) { add(new THREE.Mesh(extrude(R, z, z + m.pod.h), mats.pod)); z += m.pod.h; }
    if (m.tower.floors) {
      const A = Math.abs(R.reduce((s, p, i) => s + p[0] * R[(i + 1) % R.length][1] - R[(i + 1) % R.length][0] * p[1], 0) / 2);
      const k = Math.sqrt(Math.min(1, m.tower.plate / A));
      const TR = scaleRing(R, k), ff = I.ffTower;
      const gs = []; for (let f = 0; f < m.tower.floors; f++) gs.push(extrude(TR, z + f * ff, z + (f + 1) * ff - 0.25));
      add(new THREE.Mesh(mergeGeometries(gs, false), mats.tower)); gs.forEach((x) => x.dispose());
    }
  }
  function render() { controls.update(); renderer.render(scene, camera); }
  function loop() { if (!running) return; render(); raf = requestAnimationFrame(loop); }
  return {
    setSite(S) {
      if (site === S.site) return;
      site = S.site; ref = S.inputs.ground;
      while (scene.children.length > 2) { const o = scene.children[scene.children.length - 1]; if (o === sun) break; scene.remove(o); }
      buildCity(S); key = '';
      const [cx, cy] = local(S, S.site).reduce((a, p) => [a[0] + p[0] / S.site.length, a[1] + p[1] / S.site.length], [0, 0]);
      camera.position.set(cx - 160, 170, -cy + 200); controls.target.set(cx, 30, -cy); controls.update();
    },
    update(S) {
      if (!S.city || site !== S.site) return;
      const k = JSON.stringify([S.res && S.res.mass, S.inputs.ground, S.inputs.ffTower]);
      if (k !== key) { build(S); key = k; }
      if (!running) render();
    },
    resize() { const b = el.getBoundingClientRect(); if (!b.width) return; renderer.setSize(b.width, b.height); camera.aspect = b.width / b.height; camera.updateProjectionMatrix(); render(); },
    active(on) { running = on; cancelAnimationFrame(raf); if (on) loop(); },
    snapshot() { render(); try { return renderer.domElement.toDataURL('image/jpeg', 0.86); } catch (e) { return null; } },
    get meshes() { return groups.length; },
  };
}

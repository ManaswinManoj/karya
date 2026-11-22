// The Karya approval key: a live, procedural 3D object behind the homepage story.
// Layers: GEOMETRY (code, mm) → MATERIALS (metal, lacquer, glass) → LIGHT (a PMREM studio)
// → DIRECTION (scroll cues). One canvas, no model files, no video.
// The HTML layer owns the hold button and the copy; this file only listens to its events:
//   k3d:hold {p: 0..1}   k3d:approved   k3d:reset
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Group, Mesh, Object3D, Vector3, Vector2, Clock,
  ExtrudeGeometry, LatheGeometry, TubeGeometry, PlaneGeometry, SphereGeometry, BoxGeometry, EdgesGeometry, BufferGeometry,
  MeshPhysicalMaterial, MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial, LineSegments, Material,
  DataTexture, CanvasTexture, RepeatWrapping, RGBAFormat, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, NoColorSpace,
  PMREMGenerator, ACESFilmicToneMapping, HalfFloatType, WebGLRenderTarget, BackSide, DoubleSide, Curve, Raycaster, LinearSRGBColorSpace,
  type Shape,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { roundRect, capsule, smooth, subtract, shapesOf } from './sdf.ts';

const PAPER = '#F6F3EC', NIGHT = '#12201A';

// ---------- colour: make the canvas background land exactly on the page's paper after ACES ----------
const srgbToLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function aces([r, g, b]: number[]) {
  const s = 1 / 0.6; r *= s; g *= s; b *= s;
  const i = [0.59719 * r + 0.35458 * g + 0.04823 * b, 0.076 * r + 0.90834 * g + 0.01566 * b, 0.0284 * r + 0.13383 * g + 0.83777 * b];
  const f = i.map((v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081));
  return [1.60475 * f[0] - 0.53108 * f[1] - 0.07367 * f[2], -0.10208 * f[0] + 1.10813 * f[1] - 0.00605 * f[2], -0.00327 * f[0] - 0.07276 * f[1] + 1.07602 * f[2]];
}
/** Linear HDR colour that ACES maps onto this sRGB hex. */
function preToned(hex: string): Color {
  const c = new Color(hex); const T = [c.r, c.g, c.b]; // THREE.Color stores linear
  const x = [...T];
  for (let it = 0; it < 60; it++) {
    const f = aces(x);
    for (let k = 0; k < 3; k++) { const e = [...x]; e[k] += 1e-4; const d = (aces(e)[k] - f[k]) / 1e-4 || 1; x[k] = Math.max(0, x[k] + (T[k] - f[k]) / d); }
  }
  return new Color().setRGB(x[0], x[1], x[2], LinearSRGBColorSpace);
}

// ---------- textures made in code ----------
function brushed(kind: 'circular' | 'radial' | 'striped', size = 256): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = i / size - 0.5, y = j / size - 0.5, L = Math.hypot(x, y) || 1;
    let dx = 1, dy = 0;
    if (kind === 'circular') { dx = -y / L; dy = x / L; } else if (kind === 'radial') { dx = x / L; dy = y / L; }
    const streak = 0.55 + 0.45 * Math.abs(Math.sin((kind === 'striped' ? y : L) * 900 + Math.sin(i * 0.7) * 0.6));
    const o = (j * size + i) * 4;
    data[o] = (dx * 0.5 + 0.5) * 255; data[o + 1] = (dy * 0.5 + 0.5) * 255; data[o + 2] = streak * 255; data[o + 3] = 255;
  }
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.colorSpace = NoColorSpace; t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true; return t;
}
function speckle(base: string, dots: string[], size = 512): CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 2600; k++) { g.fillStyle = dots[k % dots.length]; g.globalAlpha = 0.25 + rnd() * 0.6; g.beginPath(); g.arc(rnd() * size, rnd() * size, rnd() < 0.92 ? rnd() * 1.6 + 0.4 : rnd() * 5 + 2, 0, 7); g.fill(); }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
function softShadow(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  const r = g.createRadialGradient(128, 128, 8, 128, 128, 128);
  r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.45, 'rgba(0,0,0,.45)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256); return new CanvasTexture(c);
}

// ---------- geometry helpers (1 unit = 1 mm, y up) ----------
function extrude(shapes: Shape[], depth: number, bevel = 0.05, segs = 3): BufferGeometry {
  const g = new ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: segs, curveSegments: 1, steps: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0); g.computeVertexNormals(); return g;
}
class Helix extends Curve<Vector3> {
  constructor(private r: number, private h: number, private turns: number) { super(); }
  getPoint(t: number, out = new Vector3()) { const a = t * Math.PI * 2 * this.turns; return out.set(Math.cos(a) * this.r, t * this.h, Math.sin(a) * this.r); }
}

type Part = { id: string; obj: Object3D; base: Vector3; lift: Vector3; order: number; spin: number; label?: { i: number; anchor: Vector3 } };
type Shot = { frame: number; framePhone: number; polar: number; azimuth: number; offsetX: number; offsetY: number; offsetYPhone: number; ty: number; explode: number; timeScale: number };

export function start(canvas: HTMLCanvasElement) {
  const phone = matchMedia('(max-width: 760px)').matches;
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  let dprCap = phone ? 1.75 : 2;
  let dpr = Math.min(devicePixelRatio || 1, dprCap);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1;

  const scene = new Scene();
  const bgPaper = preToned(PAPER), bgNight = preToned(NIGHT);
  scene.background = bgPaper.clone();
  const camera = new PerspectiveCamera(28, 1, 1, 4000);

  // ---------- LIGHT: a tiny photo studio, baked into the environment ----------
  // a high-key room: everything is scaled to the page's own brightness so metal sits on the paper, not in a cave
  const L = 0.2126 * bgPaper.r + 0.7152 * bgPaper.g + 0.0722 * bgPaper.b;
  const studio = new Scene();
  studio.add(new Mesh(new BoxGeometry(400, 400, 400), new MeshBasicMaterial({ color: bgPaper.clone().multiplyScalar(0.34), side: BackSide })));
  const floor = new Mesh(new PlaneGeometry(400, 400), new MeshBasicMaterial({ color: bgPaper.clone().multiplyScalar(0.16) })); floor.rotation.x = -Math.PI / 2; floor.position.y = -60; studio.add(floor);
  const panel = (w: number, h: number, intensity: number, pos: [number, number, number]) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(1, 0.98, 0.95).multiplyScalar(intensity * L * 0.75), side: DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); studio.add(m);
  };
  panel(90, 60, 3.2, [-90, 80, 80]);     // key softbox, upper left front
  panel(8, 130, 7, [120, 15, 50]);       // strip light, right: the bright line along every edge
  panel(8, 130, 5, [-110, 15, -90]);     // strip light, back left: rim
  panel(140, 140, 0.9, [0, 150, 0]);     // overhead fill
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio, 0.035, 1, 1000).texture;

  // ---------- MATERIALS: two per part (face, edge) ----------
  const alu = '#CFC7BA';
  const satinCirc = new MeshPhysicalMaterial({ color: alu, metalness: 1, roughness: 0.3, anisotropy: 0.8, anisotropyMap: brushed('circular') });
  const satinRadial = new MeshPhysicalMaterial({ color: '#C6BDAF', metalness: 1, roughness: 0.34, anisotropy: 0.8, anisotropyMap: brushed('radial') });
  for (const m of [satinCirc, satinRadial]) { m.anisotropyMap!.repeat.set(1 / 72, 1 / 72); m.anisotropyMap!.offset.set(0.5, 0.5); }
  const polished = new MeshPhysicalMaterial({ color: '#D9D2C6', metalness: 1, roughness: 0.07 });
  const lacquer = new MeshPhysicalMaterial({ color: '#145A36', metalness: 0, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.07 });
  const lacquerEdge = new MeshPhysicalMaterial({ color: '#1A6A41', metalness: 0, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 });
  const gold = new MeshPhysicalMaterial({ color: '#E8A317', metalness: 1, roughness: 0.22, emissive: new Color('#E8A317'), emissiveIntensity: 0 });
  const goldEdge = new MeshPhysicalMaterial({ color: '#F3C463', metalness: 1, roughness: 0.06, emissive: new Color('#E8A317'), emissiveIntensity: 0 });
  const core = new MeshStandardMaterial({ color: '#7DD3A0', emissive: new Color('#3DDC84'), emissiveIntensity: 1.5, roughness: 0.3 });
  const steel = new MeshPhysicalMaterial({ color: '#B9B4AC', metalness: 1, roughness: 0.16, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 520] });
  const glass = new MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: 0.05, transmission: 1, thickness: 4, ior: 1.5, attenuationColor: new Color('#EDE6D6'), attenuationDistance: 40 });
  const frost = new MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: 0.32, transmission: 1, thickness: 2, ior: 1.5 });
  const glassEdge = new MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: 0.04, transmission: 1, thickness: 4, ior: 1.5 });
  const stone = new MeshPhysicalMaterial({ map: speckle('#E7BFA1', ['#A0705A', '#F7E4D4', '#6E4C3E']), roughness: 0.78, sheen: 0.4, sheenColor: new Color('#FFE6D2') });
  const sand = new MeshPhysicalMaterial({ map: speckle('#E9E1D3', ['#8A7F6A', '#FFFFFF', '#B8AD98']), roughness: 0.85 });

  // ---------- GEOMETRY: every part from code, in real millimetres ----------
  const key = new Group(); scene.add(key);
  const parts: Part[] = [];
  const add = (id: string, obj: Object3D, y: number, lift: number, order: number, spin = 0, label?: Part['label']) => {
    obj.position.y = y; key.add(obj);
    parts.push({ id, obj, base: obj.position.clone(), lift: new Vector3(0, lift, 0), order, spin, label });
  };
  const mesh = (g: BufferGeometry, mats: Material | Material[]) => new Mesh(g, mats);

  // base plate 64 × 64 × 6, radial brushed face, polished edge
  add('base', mesh(extrude(shapesOf(roundRect(0, 0, 64, 64, 10), 34, 0.3), 6), [satinRadial, polished]), 0, -18, 0.1, 0,
    { i: 4, anchor: new Vector3(30, 3, 22) });
  // housing ring 56 × 56 outside, 44 × 44 inside, 10 high
  add('housing', mesh(extrude(shapesOf(subtract(roundRect(0, 0, 56, 56, 9), roundRect(0, 0, 44, 44, 6)), 30, 0.25), 10), [satinCirc, polished]), 6, -6, 0.3, 0,
    { i: 3, anchor: new Vector3(-27, 8, 20) });
  // spring Ø16 around the core, heat-tinted steel
  add('spring', mesh(new TubeGeometry(new Helix(8.5, 9, 5), 260, 0.65, 10), steel), 6, 6, 0.45);
  // core Ø14 × 10, lathe profile drawn counter-clockwise
  const coreProfile = [[0, 0], [7, 0], [7, 7.5], [6.6, 8.8], [5.4, 9.7], [3.4, 10], [0, 10]].map(([x, y]) => new Vector2(x, y));
  add('core', mesh(new LatheGeometry(coreProfile, 64), core), 6, 16, 0.55, 0,
    { i: 2, anchor: new Vector3(7, 11, 0) });
  // keycap 42 × 42 × 10, soft lacquer edges, sits 6 mm inside the housing
  const press = new Group(); key.add(press);  // moves together when you hold
  const keycap = mesh(extrude(shapesOf(roundRect(0, 0, 42, 42, 8), 24, 0.25), 8.4, 1.6, 6), [lacquer, lacquerEdge]);
  keycap.position.y = 10; press.add(keycap);
  parts.push({ id: 'keycap', obj: keycap, base: keycap.position.clone(), lift: new Vector3(0, 26, 0), order: 0.75, spin: -0.12, label: { i: 1, anchor: new Vector3(-20, 16, 14) } });
  // the tick: two capsules melted together, inlaid in marigold metal
  const tick = mesh(extrude(shapesOf(smooth(1.4, capsule(-9, -0.5, -3.2, -6.4, 2.3), capsule(-3.2, -6.4, 9.5, 7.6, 2.3)), 16, 0.12), 1.1), [gold, goldEdge]);
  tick.position.y = 10 + 8.4 + 3.2; press.add(tick);
  parts.push({ id: 'tick', obj: tick, base: tick.position.clone(), lift: new Vector3(0, 38, 0), order: 0.88, spin: -0.12 });
  // glass cap 46 × 46 × 4 floating just above
  const cap = mesh(extrude(shapesOf(roundRect(0, 0, 46, 46, 9.5), 26, 0.25), 3.6), [glass, glassEdge]);
  cap.position.y = 10 + 8.4 + 3.2 + 1.6; press.add(cap);
  parts.push({ id: 'glass', obj: cap, base: cap.position.clone(), lift: new Vector3(0, 52, 0), order: 1, spin: 0.22, label: { i: 0, anchor: new Vector3(22, 3.6, 22) } });

  // scenery from the reference: a peach stone sphere, a sand pebble, two frosted glass slabs
  const scenery = new Group(); scene.add(scenery);
  const ball = new Mesh(new SphereGeometry(13, 64, 48), stone); ball.position.set(-62, 26, -34); scenery.add(ball);
  const pebble = new Mesh(new SphereGeometry(7, 48, 32), sand); pebble.scale.set(1, 0.72, 1); pebble.position.set(54, 4, 26); scenery.add(pebble);
  const slabGeo = extrude(shapesOf(roundRect(0, 0, 64, 40, 8), 36, 0.25), 2.2);
  for (const [x, y, z, rx, rz] of [[-78, 20, -78, 1.2, 0.5], [86, 34, -66, 1.35, -0.55]]) {
    const s = new Mesh(slabGeo, [frost, glassEdge]); s.position.set(x, y, z); s.rotation.set(rx, 0.3, rz); scenery.add(s);
  }
  const shadow = new Mesh(new PlaneGeometry(130, 130), new MeshBasicMaterial({ color: 0x2a2015, alphaMap: softShadow(), transparent: true, opacity: 0.22, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.4; scene.add(shadow);

  // blueprint mode: every surface swapped for its edges
  const lineMat = new LineBasicMaterial({ color: preToned('#7DD3A0') });
  const blue: Object3D[] = [];
  key.traverse((o) => { if ((o as Mesh).isMesh) { const g = (o as Mesh).geometry; const l = new LineSegments(new EdgesGeometry(g, g.type === 'TubeGeometry' ? 40 : 9), lineMat); l.visible = false; o.add(l); blue.push(l); } });
  let blueprint = false;
  const setBlueprint = (on: boolean) => {
    blueprint = on;
    key.traverse((o) => { if ((o as Mesh).isMesh) (o as Mesh).material = on ? invisible : (o.userData.mat ??= (o as Mesh).material); });
    blue.forEach((l) => (l.visible = on)); scenery.visible = !on; shadow.visible = !on;
    document.documentElement.classList.toggle('k3d-bp', on);
  };
  const invisible = new MeshBasicMaterial({ visible: false });
  key.traverse((o) => { if ((o as Mesh).isMesh) o.userData.mat = (o as Mesh).material; });

  // ---------- post: SCENE → MSAA HDR → BLOOM (glints only) → ACES → GRAIN ----------
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.42, 0.5, Math.max(3, L * 1.35));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grain = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, t: { value: 0 }, amt: { value: 0.016 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform float t; uniform float amt; varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + t) * 43758.5453); } void main(){ vec4 c = texture2D(tDiffuse, vUv); c.rgb += (h(gl_FragCoord.xy) - .5) * amt; gl_FragColor = c; }',
  });
  composer.addPass(grain);

  // ---------- DIRECTION: scroll cues, framed by size ----------
  // offsets are fractions of the viewport (+x right, +y down). The hero cue is glued to the stage anchor.
  const CUES: Record<string, Shot> = {
    hero:     { frame: 175, framePhone: 104, polar: 30, azimuth: -20, offsetX: 0, offsetY: 0.2, offsetYPhone: 0.1, ty: 12, explode: 0, timeScale: 1 },
    close:    { frame: 78, framePhone: 62, polar: 42, azimuth: -6, offsetX: 0.24, offsetY: 0.04, offsetYPhone: 0.2, ty: 18, explode: 0, timeScale: 1 / 12 },
    apart:    { frame: 150, framePhone: 128, polar: 18, azimuth: -32, offsetX: 0, offsetY: 0.1, offsetYPhone: 0.18, ty: 30, explode: 1, timeScale: 1 },
    around:   { frame: 150, framePhone: 120, polar: 34, azimuth: 160, offsetX: -0.2, offsetY: 0, offsetYPhone: 0.2, ty: 26, explode: 0.6, timeScale: 1 },
    together: { frame: 120, framePhone: 100, polar: 30, azimuth: 340, offsetX: 0.2, offsetY: 0, offsetYPhone: 0.2, ty: 12, explode: 0, timeScale: 1 },
  };
  const anchor = document.querySelector<HTMLElement>('[data-k3d-anchor]');
  const heroShot = (): Shot => {
    if (!anchor) return CUES.hero;
    const r = anchor.getBoundingClientRect();
    return { ...CUES.hero, offsetX: (r.left + r.width / 2) / innerWidth - 0.5, offsetY: (r.top + r.height / 2) / innerHeight - 0.5, offsetYPhone: (r.top + r.height / 2) / innerHeight - 0.5 };
  };
  const story = document.querySelector<HTMLElement>('[data-k3d-story]');
  const beats = [...document.querySelectorAll<HTMLElement>('[data-beat]')];
  const cueAt = () => {
    const vh = innerHeight; const list: { y: number; s: Shot | null }[] = [{ y: 0, s: null }];
    for (const b of beats) { const r = b.getBoundingClientRect(); list.push({ y: r.top + scrollY + r.height / 2 - vh / 2, s: CUES[b.dataset.beat!] ?? CUES.hero }); }
    return list;
  };
  let cues = cueAt();
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const ease = (t: number) => t * t * (3 - 2 * t);
  const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
  const want = (): Shot => {
    const y = scrollY; let i = 0;
    while (i < cues.length - 1 && y > cues[i + 1].y) i++;
    const at = (n: number) => cues[n].s ?? heroShot();
    if (i >= cues.length - 1) return at(cues.length - 1);
    const a = at(i), b = at(i + 1), t = ease(clamp01((y - cues[i].y) / (cues[i + 1].y - cues[i].y || 1)));
    const o = {} as Shot; for (const k of Object.keys(a) as (keyof Shot)[]) o[k] = lerp(a[k], b[k], t);
    return o;
  };
  const cur: Shot = heroShot();

  // ---------- labels for the exploded view: two clean columns with leader lines ----------
  const labels = document.querySelector<HTMLElement>('[data-k3d-labels]');
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg'); labels?.appendChild(svg);
  const labelled = parts.filter((p) => p.label);
  let layers: string[][] = []; try { layers = JSON.parse(labels?.dataset.layers ?? '[]'); } catch { /* no copy, no tags */ }
  const tags = labelled.map((p) => {
    const el = document.createElement('div'); el.className = 'k3d-tag';
    const [t, sub] = layers[p.label!.i] ?? ['', ''];
    const b = document.createElement('b'); b.textContent = t; const sp = document.createElement('span'); sp.textContent = sub; el.append(b, sp); labels?.appendChild(el);
    const line = document.createElementNS(svgNS, 'path'); svg.appendChild(line); return { p, el, line };
  });

  // ---------- pulse: one clock drives everything ----------
  let time = 0, hold = 0, holdTgt = 0, flash = 0;
  addEventListener('k3d:hold', ((e: CustomEvent) => { holdTgt = e.detail.p; askTilt(); }) as EventListener);
  addEventListener('k3d:approved', () => { flash = 1; holdTgt = 0; });
  addEventListener('k3d:blueprint', ((e: CustomEvent) => setBlueprint(!!e.detail.on)) as EventListener);

  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', (e) => { mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });
  let tiltAsked = false;
  function askTilt() {
    if (tiltAsked || !phone) return; tiltAsked = true;
    const on = () => addEventListener('deviceorientation', (e) => { if (e.gamma == null) return; mouse.tx = Math.max(-1, Math.min(1, e.gamma / 30)); mouse.ty = Math.max(-1, Math.min(1, ((e.beta ?? 45) - 45) / 30)); }, { passive: true });
    const D = (window as any).DeviceOrientationEvent;
    if (D?.requestPermission) D.requestPermission().then((r: string) => r === 'granted' && on()).catch(() => {}); else on();
  }

  // touching the key itself is the same as holding the button
  const ray = new Raycaster();
  const holdBtn = document.querySelector<HTMLElement>('[data-hold]');
  canvas.addEventListener('pointerdown', (e) => {
    ray.setFromCamera(new Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
    if (ray.intersectObject(key, true).length && holdBtn) holdBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: e.pointerId }));
  });
  canvas.addEventListener('pointerup', () => holdBtn?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })));

  // ---------- size, quality, loop ----------
  let W = 0, H = 0;
  const resize = () => {
    W = innerWidth; H = innerHeight;
    renderer.setSize(W, H, false); composer.setSize(W, H); bloom.setSize(W, H);
    camera.aspect = W / H; camera.updateProjectionMatrix(); cues = cueAt();
  };
  resize(); addEventListener('resize', resize);
  new ResizeObserver(() => (cues = cueAt())).observe(document.body);

  const clock = new Clock(); let frames = 0, acc = 0, bloomOn = true, running = false, raf = 0;
  const tmp = new Vector3();
  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    // adaptive quality: step resolution down, then bloom off
    frames++; acc += dt;
    if (acc > 1.5) { const fps = frames / acc; frames = 0; acc = 0;
      if (fps < 40 && dpr > 1) { dpr = Math.max(1, dpr - 0.35); renderer.setPixelRatio(dpr); composer.setPixelRatio(dpr); resize(); }
      else if (fps < 40 && bloomOn) { bloomOn = false; bloom.enabled = false; } }

    const tgt = want(); const k = scrollY < (cues[1]?.y ?? 1) * 0.5 ? 1 - Math.exp(-dt * 30) : 1 - Math.exp(-dt * 5);
    for (const key2 of Object.keys(cur) as (keyof Shot)[]) (cur as any)[key2] += ((tgt as any)[key2] - (cur as any)[key2]) * k;
    time += dt * cur.timeScale;
    mouse.x += (mouse.tx - mouse.x) * (1 - Math.exp(-dt * 3)); mouse.y += (mouse.ty - mouse.y) * (1 - Math.exp(-dt * 3));
    scene.environmentRotation.set(mouse.y * 0.45, -mouse.x * 0.8, 0);
    key.rotation.y = mouse.x * 0.12; key.rotation.x = mouse.y * 0.05;

    // explode, staggered: top parts leave first and come back last
    const e = cur.explode;
    for (const p of parts) {
      const t = ease(clamp01((e - (1 - p.order) * 0.42) / 0.58));
      p.obj.position.copy(p.base).addScaledVector(p.lift, t); p.obj.rotation.y = p.spin * t;
    }
    // hold: the cap travels down 3.5 mm, the spring compresses, the core glows
    hold += (holdTgt - hold) * (1 - Math.exp(-dt * 18));
    flash = Math.max(0, flash - dt * 1.4);
    press.position.y = -3.5 * hold * (1 - e) + Math.sin(time * 1.2) * 0.35 * (1 - e);
    const spring = parts.find((p) => p.id === 'spring')!.obj; spring.scale.y = 1 - 0.3 * hold * (1 - e);
    core.emissiveIntensity = 1.5 + Math.sin(time * 2.4) * 0.5 + hold * 9 + flash * 16;
    gold.emissiveIntensity = goldEdge.emissiveIntensity = flash * 2.2;
    ball.position.y = 26 + Math.sin(time * 0.7) * 2; pebble.rotation.y = time * 0.15;
    (scene.background as Color).lerp(blueprint ? bgNight : bgPaper, 1 - Math.exp(-dt * 6));

    // camera: distance from the frame size, so the same cue works on a phone and a monitor
    const fovV = (camera.fov * Math.PI) / 180, fovH = 2 * Math.atan(Math.tan(fovV / 2) * camera.aspect);
    const fr = phone ? cur.framePhone : cur.frame;
    const dist = fr / 2 / Math.tan(Math.min(fovV, fovH) / 2);
    const el = (cur.polar * Math.PI) / 180, az = (cur.azimuth * Math.PI) / 180;
    camera.position.set(Math.cos(el) * Math.sin(az) * dist, cur.ty + Math.sin(el) * dist, Math.cos(el) * Math.cos(az) * dist);
    camera.lookAt(0, cur.ty, 0);
    const ox = phone ? 0 : cur.offsetX, oy = phone ? cur.offsetYPhone : cur.offsetY;
    camera.setViewOffset(W, H, -ox * W, -oy * H, W, H);

    // labels follow their parts while the key is apart (desktop only)
    const show = !phone && e > 0.7 ? clamp01((e - 0.7) / 0.25) : 0;
    if (labels) {
      labels.style.opacity = String(show);
      if (show > 0) {
        const pts = tags.map((t) => { tmp.copy(t.p.label!.anchor).applyMatrix4(t.p.obj.matrixWorld).project(camera); return { t, x: (tmp.x * 0.5 + 0.5) * W, y: (-tmp.y * 0.5 + 0.5) * H }; });
        const cx = W / 2 + ox * W;
        for (const side of [-1, 1]) {
          const col = pts.filter((p) => (p.x < cx ? -1 : 1) === side).sort((a, b) => a.y - b.y);
          let last = -1e9;
          for (const p of col) {
            const y = Math.max(p.y, last + 52); last = y;
            const x = cx + side * Math.min(W * 0.3, 420);
            p.t.el.style.transform = `translate(${side < 0 ? x - p.t.el.offsetWidth : x}px, ${y - 14}px)`;
            p.t.line.setAttribute('d', `M${x + (side < 0 ? 8 : -8)},${y} L${p.x},${p.y}`);
          }
        }
      }
    }
    // story text: revealed by scroll position (observers skip beats on heavy frames)
    for (const b of beats) { const r = b.getBoundingClientRect(); const d = Math.abs(r.top + r.height / 2 - H / 2) / (H * 0.55); b.style.setProperty('--reveal', String(clamp01(1.25 - d))); }
    grain.uniforms.t.value = time % 100;
    composer.render(dt);
  }
  // only render while the 3D part of the page is on screen
  const visible = () => !document.hidden && (!story || story.getBoundingClientRect().bottom > 0);
  const check = () => { const v = visible(); if (v && !running) { running = true; clock.getDelta(); raf = requestAnimationFrame(frame); canvas.style.visibility = 'visible'; } else if (!v && running) { running = false; cancelAnimationFrame(raf); canvas.style.visibility = 'hidden'; } };
  addEventListener('scroll', check, { passive: true }); document.addEventListener('visibilitychange', check);

  // compile every shader behind the poster, then fade the canvas in
  return renderer.compileAsync(scene, camera).then(() => {
    resize(); check();
    requestAnimationFrame(() => document.documentElement.classList.add('k3d-ready'));
    return { setBlueprint };
  });
}

const c = document.getElementById('k3d') as HTMLCanvasElement | null;
if (c) {
  document.documentElement.classList.add('k3d-on');
  start(c).catch(() => document.documentElement.classList.remove('k3d-on', 'k3d-ready'));
}

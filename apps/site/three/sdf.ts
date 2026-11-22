// 2D signed-distance shapes → traced outlines → THREE.Shape. Every flat part of the key is
// sketched here in millimetres, melted together with a smooth union, then traced with
// marching squares. No model files: the geometry is this code.
import { Shape, Path, Vector2 } from 'three';

export type SDF = (x: number, y: number) => number;

export const circle = (cx: number, cy: number, r: number): SDF => (x, y) => Math.hypot(x - cx, y - cy) - r;

export const roundRect = (cx: number, cy: number, w: number, h: number, r: number): SDF => (x, y) => {
  const qx = Math.abs(x - cx) - w / 2 + r, qy = Math.abs(y - cy) - h / 2 + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};

export const capsule = (ax: number, ay: number, bx: number, by: number, r: number): SDF => (x, y) => {
  const px = x - ax, py = y - ay, dx = bx - ax, dy = by - ay;
  const h = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - dx * h, py - dy * h) - r;
};

/** Polynomial smooth-min: k is the fillet radius in mm (the "melt"). */
export const smooth = (k: number, ...s: SDF[]): SDF => (x, y) => {
  let d = s[0](x, y);
  for (let i = 1; i < s.length; i++) {
    const b = s[i](x, y), h = Math.max(k - Math.abs(d - b), 0) / k;
    d = Math.min(d, b) - h * h * k * 0.25;
  }
  return d;
};

export const subtract = (a: SDF, b: SDF): SDF => (x, y) => Math.max(a(x, y), -b(x, y));

type P = [number, number];

/** Marching squares at d = 0, joined into closed loops, simplified. */
export function traceLoops(f: SDF, half: number, step = 0.25): P[][] {
  const x0 = -half, y0 = -half, n = Math.ceil((2 * half) / step) + 1;
  const v = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = f(x0 + i * step, y0 + j * step); v[j * n + i] = d === 0 ? 1e-9 : d; }
  const pts = new Map<string, P>();
  const adj = new Map<string, string[]>();
  const ep = (k: 'h' | 'v', i: number, j: number) => {
    const key = `${k}${i},${j}`;
    if (!pts.has(key)) {
      const a = v[j * n + i], b = k === 'h' ? v[j * n + i + 1] : v[(j + 1) * n + i], t = a / (a - b);
      pts.set(key, k === 'h' ? [x0 + (i + t) * step, y0 + j * step] : [x0 + i * step, y0 + (j + t) * step]);
    }
    return key;
  };
  const link = (a: string, b: string) => { (adj.get(a) ?? adj.set(a, []).get(a)!).push(b); (adj.get(b) ?? adj.set(b, []).get(b)!).push(a); };
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const c0 = v[j * n + i], c1 = v[j * n + i + 1], c2 = v[(j + 1) * n + i + 1], c3 = v[(j + 1) * n + i];
    const idx = (c0 < 0 ? 1 : 0) | (c1 < 0 ? 2 : 0) | (c2 < 0 ? 4 : 0) | (c3 < 0 ? 8 : 0);
    if (idx === 0 || idx === 15) continue;
    const e = [() => ep('h', i, j), () => ep('v', i + 1, j), () => ep('h', i, j + 1), () => ep('v', i, j)];
    const mid = (c0 + c1 + c2 + c3) / 4 < 0;
    const T: Record<number, number[][]> = {
      1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[0, 2]],
      11: [[1, 2]], 12: [[1, 3]], 13: [[0, 1]], 14: [[3, 0]],
      5: mid ? [[0, 1], [2, 3]] : [[3, 0], [1, 2]], 10: mid ? [[3, 0], [1, 2]] : [[0, 1], [2, 3]],
    };
    for (const [a, b] of T[idx]) link(e[a](), e[b]());
  }
  const seen = new Set<string>(), loops: P[][] = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop: P[] = []; let prev = '', cur = start;
    while (!seen.has(cur)) {
      seen.add(cur); loop.push(pts.get(cur)!);
      const nb = adj.get(cur)!; const next = nb[0] !== prev ? nb[0] : nb[1];
      prev = cur; cur = next;
      if (!cur) break;
    }
    if (loop.length > 8) loops.push(rdp(loop, 0.008));
  }
  return loops;
}

function rdp(p: P[], eps: number): P[] {
  if (p.length < 4) return p;
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!; let md = 0, mi = -1;
    const [ax, ay] = p[a], [bx, by] = p[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i][0] - ax) * dy - (p[i][1] - ay) * dx) / L; if (d > md) { md = d; mi = i; } }
    if (md > eps && mi > 0) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return p.filter((_, i) => keep[i]);
}

const area = (p: P[]) => p.reduce((s, [x, y], i) => { const [x2, y2] = p[(i + 1) % p.length]; return s + x * y2 - x2 * y; }, 0) / 2;
const inside = ([x, y]: P, poly: P[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

/** Loops → shapes with holes (even nesting depth = outline, odd = hole). */
export function toShapes(loops: P[][]): Shape[] {
  const sorted = [...loops].sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  const outers: { loop: P[]; shape: Shape }[] = [];
  for (const loop of sorted) {
    const parents = outers.filter((o) => inside(loop[0], o.loop));
    const holeOf = sorted.filter((o) => o !== loop && Math.abs(area(o)) > Math.abs(area(loop)) && inside(loop[0], o)).length % 2 === 1;
    const pts = loop.map(([x, y]) => new Vector2(x, y));
    if (holeOf && parents.length) parents[parents.length - 1].shape.holes.push(new Path(pts));
    else outers.push({ loop, shape: new Shape(pts) });
  }
  return outers.map((o) => o.shape);
}

export const shapesOf = (f: SDF, half: number, step?: number) => toShapes(traceLoops(f, half, step));

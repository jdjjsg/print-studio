// Model layer: parts, primitives, booleans and print metrics.
// Booleans run on the manifold-3d WASM kernel, which guarantees a closed,
// manifold result, so every exported STL is watertight.

import Module from '../vendor/manifold.js';
import * as G from './geom.js';

let wasm = null;
let M = null;

export async function initEngine() {
  wasm = await Module();
  wasm.setup();
  M = wasm.Manifold;
  return wasm;
}

export const TYPES = {
  box: {
    label: 'Box',
    fields: [['w', 'Width'], ['d', 'Depth'], ['h', 'Height']],
    defaults: { w: 30, d: 30, h: 30 },
  },
  cylinder: {
    label: 'Cylinder',
    fields: [['dia', 'Diameter'], ['h', 'Height']],
    defaults: { dia: 30, h: 40 },
  },
  tube: {
    label: 'Tube',
    fields: [['dia', 'Outer diameter'], ['dia2', 'Inner diameter'], ['h', 'Height']],
    defaults: { dia: 30, dia2: 20, h: 30 },
  },
  sphere: {
    label: 'Sphere',
    fields: [['dia', 'Diameter']],
    defaults: { dia: 30 },
  },
  ellipsoid: {
    label: 'Ellipsoid',
    fields: [['dx', 'X size'], ['dy', 'Y size'], ['dz', 'Z size']],
    defaults: { dx: 50, dy: 30, dz: 25 },
  },
  cone: {
    label: 'Cone',
    fields: [['dia', 'Bottom diameter'], ['dia2', 'Top diameter'], ['h', 'Height']],
    defaults: { dia: 30, dia2: 0, h: 40 },
  },
  torus: {
    label: 'Torus',
    fields: [['dia', 'Outer diameter'], ['dia2', 'Tube thickness']],
    defaults: { dia: 40, dia2: 10 },
  },
};

let seq = 1;
export function makePart(type, patch = {}) {
  const def = TYPES[type];
  const params = Object.assign({}, def.defaults, patch.params || {});
  const part = {
    id: 'p' + (seq++),
    name: patch.name || def.label,
    type,
    params,
    pos: patch.pos ? patch.pos.slice() : [0, 0, heightOf(type, params) / 2],
    rot: patch.rot ? patch.rot.slice() : [0, 0, 0],
    op: patch.op || 'add',
    detail: patch.detail || 48,
  };
  return part;
}

export function heightOf(type, p) {
  if (type === 'box') return p.h;
  if (type === 'cylinder' || type === 'tube' || type === 'cone') return p.h;
  if (type === 'sphere') return p.dia;
  if (type === 'ellipsoid') return p.dz;
  if (type === 'torus') return p.dia2;
  return 10;
}

function solidFor(part) {
  const p = part.params;
  const det = Math.max(12, Math.min(160, Math.round(part.detail || 48)));
  let m;
  switch (part.type) {
    case 'box':
      m = M.cube([Math.max(0.1, p.w), Math.max(0.1, p.d), Math.max(0.1, p.h)], true);
      break;
    case 'cylinder':
      m = M.cylinder(Math.max(0.1, p.h), Math.max(0.05, p.dia / 2), Math.max(0.05, p.dia / 2), det, true);
      break;
    case 'tube': {
      const outer = M.cylinder(Math.max(0.1, p.h), Math.max(0.05, p.dia / 2), Math.max(0.05, p.dia / 2), det, true);
      const innerH = Math.max(0.1, p.h) + 2;
      const inner = M.cylinder(innerH, Math.max(0.05, Math.min(p.dia2 / 2, p.dia / 2 - 0.05)), Math.max(0.05, Math.min(p.dia2 / 2, p.dia / 2 - 0.05)), det, true);
      m = M.difference(outer, inner);
      outer.delete();
      inner.delete();
      break;
    }
    case 'sphere':
      m = M.sphere(Math.max(0.05, p.dia / 2), det);
      break;
    case 'ellipsoid': {
      const s = M.sphere(0.5, det);
      m = s.transform([p.dx, 0, 0, 0, 0, p.dy, 0, 0, 0, 0, p.dz, 0]);
      s.delete();
      break;
    }
    case 'cone':
      m = M.cylinder(Math.max(0.1, p.h), Math.max(0.05, p.dia / 2), Math.max(0.001, p.dia2 / 2), det, true);
      break;
    case 'torus': {
      const r = Math.max(0.05, p.dia2 / 2);
      const R = Math.max(r + 0.05, p.dia / 2 - r);
      const n = Math.max(10, Math.round(det / 2));
      const poly = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        poly.push([R + r * Math.cos(a), r * Math.sin(a)]);
      }
      m = M.revolve(poly, det);
      break;
    }
    default:
      m = M.cube([10, 10, 10], true);
  }
  if (part.rot[0] || part.rot[1] || part.rot[2]) {
    const r = m.rotate(part.rot.map((v) => v));
    m.delete();
    m = r;
  }
  if (part.pos[0] || part.pos[1] || part.pos[2]) {
    const t = m.translate(part.pos);
    m.delete();
    m = t;
  }
  return m;
}

export function partBounds(part) {
  const s = solidFor(part);
  const b = s.boundingBox();
  s.delete();
  return { min: b.min, max: b.max, size: [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]] };
}

function meshOf(manifold) {
  const mesh = manifold.getMesh();
  const stride = mesh.numProp || 3;
  const nv = mesh.numVert;
  const verts = new Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    verts[i * 3] = mesh.vertProperties[i * stride];
    verts[i * 3 + 1] = mesh.vertProperties[i * stride + 1];
    verts[i * 3 + 2] = mesh.vertProperties[i * stride + 2];
  }
  const tris = Array.from(mesh.triVerts);
  return { verts, tris };
}

// Fold the part list in order: add = union, cut = difference, intersect = intersection.
export function buildModel(parts) {
  let acc = null;
  let status = 'ok';
  const kept = [];
  for (const part of parts) {
    let solid;
    try {
      solid = solidFor(part);
    } catch (e) {
      status = 'error';
      continue;
    }
    kept.push(solid);
    if (!acc) {
      if (part.op === 'cut' || part.op === 'intersect') {
        status = 'no-base';
        continue;
      }
      acc = solid;
      continue;
    }
    let next;
    try {
      if (part.op === 'add') next = M.union(acc, solid);
      else if (part.op === 'cut') next = M.difference(acc, solid);
      else next = M.intersection(acc, solid);
    } catch (e) {
      status = 'error';
      continue;
    }
    acc.delete();
    acc = next;
  }
  for (const s of kept) if (s !== acc) { try { s.delete(); } catch (e) {} }

  if (!acc) {
    return { empty: true, status, mesh: { verts: [], tris: [] }, volume: 0, area: 0, triangles: 0 };
  }
  const mesh = meshOf(acc);
  const volume = acc.volume();
  const area = acc.surfaceArea();
  const bb = acc.boundingBox();
  const rep = G.manifold(mesh);
  acc.delete();
  return {
    empty: volume < 1e-6,
    status,
    mesh,
    volume,
    area,
    triangles: rep.triangles,
    watertight: rep.watertight,
    open: rep.open,
    nonManifold: rep.nonManifold,
    bbox: {
      min: bb.min,
      max: bb.max,
      size: [bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]],
    },
  };
}

export const MATERIALS = {
  PLA: 1.24,
  PETG: 1.27,
  ABS: 1.04,
  TPU: 1.21,
  Resin: 1.15,
};

// Shell-and-infill estimate: walls are solid, the interior is filled at the
// chosen infill. Real slicers differ in details, so this is an estimate.
export function estimate(metrics, settings) {
  const density = MATERIALS[settings.material] || 1.24;
  const wall = Math.max(0.2, settings.lineWidth * settings.perimeters);
  const shellVol = Math.min(metrics.volume, metrics.area * wall);
  const coreVol = Math.max(0, metrics.volume - shellVol);
  const solidVol = shellVol + coreVol * (settings.infill / 100);
  return {
    grams: (solidVol / 1000) * density,
    cm3: solidVol / 1000,
    wall,
    density,
  };
}

export function warnings(parts, metrics, settings) {
  const out = [];
  if (metrics.empty) {
    out.push({ level: 'error', text: 'The model has no volume yet.' });
    return out;
  }
  if (!metrics.watertight) {
    out.push({ level: 'error', text: `Not watertight: ${metrics.open} open edge${metrics.open === 1 ? '' : 's'}.` });
  }
  const size = metrics.bbox.size;
  const bed = settings.bed;
  const over = [];
  if (size[0] > bed[0]) over.push('width');
  if (size[1] > bed[1]) over.push('depth');
  if (size[2] > bed[2]) over.push('height');
  if (over.length) {
    out.push({ level: 'error', text: `Larger than the bed (${bed.join(' x ')} mm) in ${over.join(' and ')}.` });
  }
  if (metrics.bbox.min[2] < -0.05) {
    out.push({ level: 'warn', text: `Below the plate by ${Math.abs(metrics.bbox.min[2]).toFixed(1)} mm.` });
  } else if (metrics.bbox.min[2] > 0.25) {
    out.push({ level: 'warn', text: `Floating ${metrics.bbox.min[2].toFixed(1)} mm above the plate.` });
  }
  const minWall = Math.max(0.8, settings.lineWidth * 2);
  for (const part of parts) {
    const p = part.params;
    let thin = null;
    if (part.type === 'tube') {
      const wall = (p.dia - p.dia2) / 2;
      if (wall < minWall) thin = `wall ${wall.toFixed(2)} mm`;
    } else if (part.type === 'box') {
      const m = Math.min(p.w, p.d, p.h);
      if (m < minWall) thin = `${m.toFixed(2)} mm thick`;
    } else if (part.type === 'cylinder' || part.type === 'cone') {
      const m = Math.min(p.dia, p.h);
      if (m < minWall) thin = `${m.toFixed(2)} mm`;
    } else if (part.type === 'sphere') {
      if (p.dia < minWall) thin = `${p.dia.toFixed(2)} mm across`;
    } else if (part.type === 'ellipsoid') {
      const m = Math.min(p.dx, p.dy, p.dz);
      if (m < minWall) thin = `${m.toFixed(2)} mm across`;
    } else if (part.type === 'torus') {
      if (p.dia2 < minWall) thin = `tube ${p.dia2.toFixed(2)} mm`;
    }
    if (thin) {
      out.push({ level: 'warn', text: `"${part.name}" is thinner than ${minWall.toFixed(1)} mm (${thin}).` });
    }
  }
  if (metrics.volume / 1000 < 0.05) {
    out.push({ level: 'warn', text: 'Very small volume, under 0.05 cm3.' });
  }
  return out;
}

export const PRESETS = {
  organ: () => [
    makePart('ellipsoid', { name: 'Body', params: { dx: 70, dy: 46, dz: 38 }, pos: [0, 0, 19], detail: 64 }),
    makePart('ellipsoid', { name: 'Cavity', op: 'cut', params: { dx: 58, dy: 34, dz: 28 }, pos: [0, 0, 21], detail: 64 }),
    makePart('tube', { name: 'Duct', params: { dia: 18, dia2: 10, h: 40 }, pos: [-33, 0, 19], rot: [0, 90, 0], detail: 48 }),
  ],
  vessel: () => [
    makePart('tube', { name: 'Trunk', params: { dia: 22, dia2: 14, h: 80 }, pos: [0, 0, 40], detail: 48 }),
    makePart('sphere', { name: 'Junction', params: { dia: 26 }, pos: [0, 0, 62], detail: 48 }),
    makePart('tube', { name: 'Branch', params: { dia: 16, dia2: 9, h: 52 }, pos: [22, 0, 62], rot: [0, 90, 0], detail: 48 }),
  ],
  joint: () => [
    makePart('sphere', { name: 'Ball', params: { dia: 34 }, pos: [0, 0, 46], detail: 64 }),
    makePart('cylinder', { name: 'Stem', params: { dia: 16, h: 34 }, pos: [0, 0, 17], detail: 48 }),
    makePart('sphere', { name: 'Socket', op: 'cut', params: { dia: 30 }, pos: [0, 0, 56], detail: 64 }),
  ],
};

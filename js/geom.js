// Primitives, mesh utilities and print metrics. All lengths in millimetres.

const TAU = Math.PI * 2;

function emptyMesh() { return { verts: [], tris: [] }; }

function pushTri(m, a, b, c) {
  const base = m.verts.length / 3;
  m.verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  m.tris.push(base, base + 1, base + 2);
}

export function box(w, d, h) {
  const x = w / 2, y = d / 2, z = h / 2;
  const v = [
    [-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z],
    [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z],
  ];
  const m = emptyMesh();
  const f = [
    [0, 3, 2], [0, 2, 1],
    [4, 5, 6], [4, 6, 7],
    [0, 1, 5], [0, 5, 4],
    [1, 2, 6], [1, 6, 5],
    [2, 3, 7], [2, 7, 6],
    [3, 0, 4], [3, 4, 7],
  ];
  for (const t of f) pushTri(m, v[t[0]], v[t[1]], v[t[2]]);
  return m;
}

function ring(r, z, seg) {
  const pts = [];
  for (let k = 0; k < seg; k++) {
    const a = (k / seg) * TAU;
    pts.push([r * Math.cos(a), r * Math.sin(a), z]);
  }
  return pts;
}

export function cylinder(dia, h, seg) {
  const seg2 = Math.max(8, Math.round(seg));
  const r = dia / 2, z = h / 2;
  const bot = ring(r, -z, seg2), top = ring(r, z, seg2);
  const m = emptyMesh();
  for (let k = 0; k < seg2; k++) {
    const k2 = (k + 1) % seg2;
    pushTri(m, bot[k], bot[k2], top[k2]);
    pushTri(m, bot[k], top[k2], top[k]);
    pushTri(m, [0, 0, -z], bot[k2], bot[k]);
    pushTri(m, [0, 0, z], top[k], top[k2]);
  }
  return m;
}

export function tube(dOuter, dInner, h, seg) {
  const seg2 = Math.max(8, Math.round(seg));
  const R = dOuter / 2, r = Math.min(dInner / 2, R - 0.01), z = h / 2;
  const ob = ring(R, -z, seg2), ot = ring(R, z, seg2);
  const ib = ring(r, -z, seg2), it = ring(r, z, seg2);
  const m = emptyMesh();
  for (let k = 0; k < seg2; k++) {
    const k2 = (k + 1) % seg2;
    // outer wall (outward)
    pushTri(m, ob[k], ob[k2], ot[k2]);
    pushTri(m, ob[k], ot[k2], ot[k]);
    // inner wall (inward)
    pushTri(m, ib[k], it[k], it[k2]);
    pushTri(m, ib[k], it[k2], ib[k2]);
    // top annulus (+z)
    pushTri(m, ot[k], it[k2], it[k]);
    pushTri(m, ot[k], ot[k2], it[k2]);
    // bottom annulus (-z)
    pushTri(m, ob[k], ib[k], ib[k2]);
    pushTri(m, ob[k], ib[k2], ob[k2]);
  }
  return m;
}

export function sphere(dia, seg, rings) {
  const seg2 = Math.max(8, Math.round(seg));
  const rings2 = Math.max(4, Math.round(rings));
  const r = dia / 2;
  const m = emptyMesh();
  const pt = (i, j) => {
    const phi = -Math.PI / 2 + (i / rings2) * Math.PI;
    const th = (j / seg2) * TAU;
    return [r * Math.cos(phi) * Math.cos(th), r * Math.cos(phi) * Math.sin(th), r * Math.sin(phi)];
  };
  for (let i = 0; i < rings2; i++) {
    for (let j = 0; j < seg2; j++) {
      const a = pt(i, j), b = pt(i, j + 1), c = pt(i + 1, j + 1), d = pt(i + 1, j);
      pushTri(m, a, b, c);
      pushTri(m, a, c, d);
    }
  }
  return m;
}

export function ellipsoid(dx, dy, dz, seg, rings) {
  const m = sphere(2, seg, rings);
  const sx = dx / 2, sy = dy / 2, sz = dz / 2;
  for (let i = 0; i < m.verts.length; i += 3) {
    m.verts[i] *= sx; m.verts[i + 1] *= sy; m.verts[i + 2] *= sz;
  }
  return m;
}

export function cone(dBottom, dTop, h, seg) {
  const seg2 = Math.max(8, Math.round(seg));
  const r0 = dBottom / 2, r1 = Math.max(0, dTop) / 2, z = h / 2;
  const bot = ring(r0, -z, seg2);
  const m = emptyMesh();
  if (r1 < 1e-6) {
    const apex = [0, 0, z];
    for (let k = 0; k < seg2; k++) {
      const k2 = (k + 1) % seg2;
      pushTri(m, bot[k], bot[k2], apex);
      pushTri(m, [0, 0, -z], bot[k2], bot[k]);
    }
    return m;
  }
  const top = ring(r1, z, seg2);
  for (let k = 0; k < seg2; k++) {
    const k2 = (k + 1) % seg2;
    pushTri(m, bot[k], bot[k2], top[k2]);
    pushTri(m, bot[k], top[k2], top[k]);
    pushTri(m, [0, 0, -z], bot[k2], bot[k]);
    pushTri(m, [0, 0, z], top[k], top[k2]);
  }
  return m;
}

export function torus(dOuter, thick, seg, rings) {
  const seg2 = Math.max(12, Math.round(seg));
  const rings2 = Math.max(8, Math.round(rings));
  const r = thick / 2;
  const R = Math.max(r + 0.01, dOuter / 2 - r);
  const m = emptyMesh();
  const pt = (i, j) => {
    const u = (i / seg2) * TAU;
    const v = (j / rings2) * TAU;
    return [(R + r * Math.cos(v)) * Math.cos(u), (R + r * Math.cos(v)) * Math.sin(u), r * Math.sin(v)];
  };
  for (let i = 0; i < seg2; i++) {
    for (let j = 0; j < rings2; j++) {
      const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
      pushTri(m, a, b, c);
      pushTri(m, a, c, d);
    }
  }
  return m;
}

const DEG = Math.PI / 180;

export function transform(mesh, pos, rot) {
  const [rx, ry, rz] = rot.map((v) => v * DEG);
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const out = { verts: new Array(mesh.verts.length), tris: mesh.tris.slice() };
  for (let i = 0; i < mesh.verts.length; i += 3) {
    let x = mesh.verts[i], y = mesh.verts[i + 1], z = mesh.verts[i + 2];
    // X then Y then Z
    let y1 = y * cx - z * sx, z1 = y * sx + z * cx;
    let x1 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
    let x2 = x1 * cz - y1 * sz, y2 = x1 * sz + y1 * cz;
    out.verts[i] = x2 + pos[0];
    out.verts[i + 1] = y2 + pos[1];
    out.verts[i + 2] = z2 + pos[2];
  }
  return out;
}

export function weld(mesh, eps = 1e-4) {
  const map = new Map();
  const verts = [];
  const remap = new Int32Array(mesh.verts.length / 3);
  for (let i = 0; i < mesh.verts.length; i += 3) {
    const k = `${Math.round(mesh.verts[i] / eps)},${Math.round(mesh.verts[i + 1] / eps)},${Math.round(mesh.verts[i + 2] / eps)}`;
    let id = map.get(k);
    if (id === undefined) {
      id = verts.length / 3;
      map.set(k, id);
      verts.push(mesh.verts[i], mesh.verts[i + 1], mesh.verts[i + 2]);
    }
    remap[i / 3] = id;
  }
  const tris = [];
  for (let i = 0; i < mesh.tris.length; i += 3) {
    const a = remap[mesh.tris[i]], b = remap[mesh.tris[i + 1]], c = remap[mesh.tris[i + 2]];
    if (a === b || b === c || a === c) continue;
    // drop zero-area triangles
    const ax = verts[a * 3], ay = verts[a * 3 + 1], az = verts[a * 3 + 2];
    const ux = verts[b * 3] - ax, uy = verts[b * 3 + 1] - ay, uz = verts[b * 3 + 2] - az;
    const vx = verts[c * 3] - ax, vy = verts[c * 3 + 1] - ay, vz = verts[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (Math.hypot(nx, ny, nz) < 1e-9) continue;
    tris.push(a, b, c);
  }
  return { verts, tris };
}

export function flip(mesh) {
  const tris = [];
  for (let i = 0; i < mesh.tris.length; i += 3) tris.push(mesh.tris[i], mesh.tris[i + 2], mesh.tris[i + 1]);
  return { verts: mesh.verts.slice(), tris };
}

export function bbox(mesh) {
  if (!mesh.verts.length) return { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0], center: [0, 0, 0] };
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.verts.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = mesh.verts[i + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  return { min, max, size, center: [min[0] + size[0] / 2, min[1] + size[1] / 2, min[2] + size[2] / 2] };
}

export function volume(mesh) {
  const v = mesh.verts, t = mesh.tris;
  let sum = 0;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
    const ax = v[a], ay = v[a + 1], az = v[a + 2];
    const bx = v[b], by = v[b + 1], bz = v[b + 2];
    const cx = v[c], cy = v[c + 1], cz = v[c + 2];
    sum += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return sum / 6;
}

export function area(mesh) {
  const v = mesh.verts, t = mesh.tris;
  let sum = 0;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
    const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2];
    const wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    sum += Math.hypot(nx, ny, nz) / 2;
  }
  return sum;
}

// Edges of a closed surface must be used exactly twice, once in each direction.
export function manifold(mesh) {
  const edges = new Map();
  const t = mesh.tris;
  for (let i = 0; i < t.length; i += 3) {
    const tri = [t[i], t[i + 1], t[i + 2]];
    for (let k = 0; k < 3; k++) {
      const a = tri[k], b = tri[(k + 1) % 3];
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      let e = edges.get(key);
      if (!e) { e = { count: 0, dir: 0 }; edges.set(key, e); }
      e.count++;
      e.dir += a < b ? 1 : -1;
    }
  }
  let open = 0, nonManifold = 0, flipped = 0;
  for (const e of edges.values()) {
    if (e.count === 1) open++;
    else if (e.count > 2) nonManifold++;
    else if (e.dir !== 0) flipped++;
  }
  return {
    watertight: open === 0 && nonManifold === 0 && flipped === 0,
    open, nonManifold, flipped,
    edges: edges.size,
    triangles: t.length / 3,
    vertices: mesh.verts.length / 3,
  };
}

export function toBinarySTL(mesh, name = 'model') {
  const v = mesh.verts, t = mesh.tris;
  const count = t.length / 3;
  const buf = new ArrayBuffer(84 + count * 50);
  const view = new DataView(buf);
  const enc = new TextEncoder().encode(`Print Studio ${name}`.slice(0, 79));
  new Uint8Array(buf, 0, enc.length).set(enc);
  view.setUint32(80, count, true);
  let off = 84;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
    const ax = v[a], ay = v[a + 1], az = v[a + 2];
    const bx = v[b], by = v[b + 1], bz = v[b + 2];
    const cx = v[c], cy = v[c + 1], cz = v[c + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const wx = cx - ax, wy = cy - ay, wz = cz - az;
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    view.setFloat32(off, nx, true); view.setFloat32(off + 4, ny, true); view.setFloat32(off + 8, nz, true);
    view.setFloat32(off + 12, ax, true); view.setFloat32(off + 16, ay, true); view.setFloat32(off + 20, az, true);
    view.setFloat32(off + 24, bx, true); view.setFloat32(off + 28, by, true); view.setFloat32(off + 32, bz, true);
    view.setFloat32(off + 36, cx, true); view.setFloat32(off + 40, cy, true); view.setFloat32(off + 44, cz, true);
    view.setUint16(off + 48, 0, true);
    off += 50;
  }
  return buf;
}

export function fromSTL(buffer) {
  const view = new DataView(buffer);
  const head = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(80, buffer.byteLength)));
  const triCount = buffer.byteLength >= 84 ? view.getUint32(80, true) : 0;
  const isBinary = buffer.byteLength >= 84 && 84 + triCount * 50 === buffer.byteLength;
  const m = emptyMesh();
  if (isBinary) {
    let off = 84;
    for (let i = 0; i < triCount; i++) {
      const p = [];
      for (let k = 0; k < 3; k++) {
        p.push([
          view.getFloat32(off + 12 + k * 12, true),
          view.getFloat32(off + 16 + k * 12, true),
          view.getFloat32(off + 20 + k * 12, true),
        ]);
      }
      pushTri(m, p[0], p[1], p[2]);
      off += 50;
    }
    return m;
  }
  if (!head.trimStart().startsWith('solid') && !/facet/i.test(head)) {
    throw new Error('Not an STL file');
  }
  const text = new TextDecoder().decode(new Uint8Array(buffer));
  const re = /vertex\s+(-?[\d.eE+]+)\s+(-?[\d.eE+]+)\s+(-?[\d.eE+]+)/g;
  let match, pts = [];
  while ((match = re.exec(text))) {
    pts.push([parseFloat(match[1]), parseFloat(match[2]), parseFloat(match[3])]);
  }
  for (let i = 0; i + 2 < pts.length; i += 3) pushTri(m, pts[i], pts[i + 1], pts[i + 2]);
  return m;
}

export const PRIMITIVES = {
  box: { label: 'Box', fields: [['w', 'Width'], ['d', 'Depth'], ['h', 'Height']], make: (p, q) => box(p.w, p.d, p.h), defaults: { w: 30, d: 30, h: 30 } },
  cylinder: { label: 'Cylinder', fields: [['dia', 'Diameter'], ['h', 'Height']], make: (p, q) => cylinder(p.dia, p.h, q), defaults: { dia: 30, h: 40 } },
  tube: { label: 'Tube', fields: [['dia', 'Outer diameter'], ['dia2', 'Inner diameter'], ['h', 'Height']], make: (p, q) => tube(p.dia, p.dia2, p.h, q), defaults: { dia: 30, dia2: 20, h: 30 } },
  sphere: { label: 'Sphere', fields: [['dia', 'Diameter']], make: (p, q) => sphere(p.dia, q, Math.max(8, Math.round(q / 2))), defaults: { dia: 30 } },
  ellipsoid: { label: 'Ellipsoid', fields: [['dx', 'X size'], ['dy', 'Y size'], ['dz', 'Z size']], make: (p, q) => ellipsoid(p.dx, p.dy, p.dz, q, Math.max(8, Math.round(q / 2))), defaults: { dx: 50, dy: 30, dz: 25 } },
  cone: { label: 'Cone', fields: [['dia', 'Bottom diameter'], ['dia2', 'Top diameter'], ['h', 'Height']], make: (p, q) => cone(p.dia, p.dia2, p.h, q), defaults: { dia: 30, dia2: 0, h: 40 } },
  torus: { label: 'Torus', fields: [['dia', 'Outer diameter'], ['dia2', 'Tube thickness']], make: (p, q) => torus(p.dia, p.dia2, q, Math.max(10, Math.round(q / 2))), defaults: { dia: 40, dia2: 10 } },
};

// ---- T-junction repair -------------------------------------------------
// CSG output can leave a long edge on one face meeting several short edges on
// the neighbouring face. That reads as an open edge to a slicer. This pass
// splits the long edge at every vertex that lies on it, which closes the seam.

export function repair(mesh, tol = 1e-2, maxPasses = 4) {
  let cur = weld(mesh, 1e-3);
  for (let pass = 0; pass < maxPasses; pass++) {
    const verts = cur.verts;
    const tris = cur.tris;
    const nv = verts.length / 3;
    const KEY = 1 << 21;
    const ekey = (a, b) => (a < b ? a * KEY + b : b * KEY + a);
    const count = new Map();
    for (let i = 0; i < tris.length; i += 3) {
      const t = [tris[i], tris[i + 1], tris[i + 2]];
      for (let k = 0; k < 3; k++) {
        const key = ekey(t[k], t[(k + 1) % 3]);
        count.set(key, (count.get(key) || 0) + 1);
      }
    }
    let boundary = 0;
    for (const c of count.values()) if (c === 1) boundary++;
    if (boundary === 0) break;

    // spatial hash of vertices, 1 mm cells
    const cell = 1;
    const grid = new Map();
    const gkey = (x, y, z) => `${x},${y},${z}`;
    for (let i = 0; i < nv; i++) {
      const k = gkey(Math.floor(verts[i * 3] / cell), Math.floor(verts[i * 3 + 1] / cell), Math.floor(verts[i * 3 + 2] / cell));
      let arr = grid.get(k);
      if (!arr) { arr = []; grid.set(k, arr); }
      arr.push(i);
    }
    const onEdge = new Map();
    const splitPoints = (a, b) => {
      const key = ekey(a, b);
      if (onEdge.has(key)) return onEdge.get(key);
      const ax = verts[a * 3], ay = verts[a * 3 + 1], az = verts[a * 3 + 2];
      const bx = verts[b * 3], by = verts[b * 3 + 1], bz = verts[b * 3 + 2];
      const dx = bx - ax, dy = by - ay, dz = bz - az;
      const L2 = dx * dx + dy * dy + dz * dz;
      const L = Math.sqrt(L2);
      const found = [];
      if (L > 1e-9) {
        const steps = Math.max(1, Math.ceil(L / (cell * 0.5)));
        const seen = new Set();
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const px = ax + dx * t, py = ay + dy * t, pz = az + dz * t;
          const cx = Math.floor(px / cell), cy = Math.floor(py / cell), cz = Math.floor(pz / cell);
          for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) for (let oz = -1; oz <= 1; oz++) {
            const arr = grid.get(gkey(cx + ox, cy + oy, cz + oz));
            if (!arr) continue;
            for (const vi of arr) {
              if (vi === a || vi === b || seen.has(vi)) continue;
              const vx = verts[vi * 3] - ax, vy = verts[vi * 3 + 1] - ay, vz = verts[vi * 3 + 2] - az;
              const tt = (vx * dx + vy * dy + vz * dz) / L2;
              if (tt <= 1e-7 || tt >= 1 - 1e-7) continue;
              const ex = vx - dx * tt, ey = vy - dy * tt, ez = vz - dz * tt;
              if (Math.hypot(ex, ey, ez) > tol) continue;
              seen.add(vi);
              found.push([tt, vi]);
            }
          }
        }
        found.sort((p, q) => p[0] - q[0]);
      }
      const ids = found.map((f) => f[1]);
      onEdge.set(key, ids);
      return ids;
    };

    const out = [];
    for (let i = 0; i < tris.length; i += 3) {
      const t = [tris[i], tris[i + 1], tris[i + 2]];
      let touched = false;
      for (let k = 0; k < 3; k++) {
        if (count.get(ekey(t[k], t[(k + 1) % 3])) === 1) { touched = true; break; }
      }
      if (!touched) { out.push(t[0], t[1], t[2]); continue; }
      const poly = [];
      for (let k = 0; k < 3; k++) {
        const a = t[k], b = t[(k + 1) % 3];
        poly.push(a);
        if (count.get(ekey(a, b)) === 1) {
          const extra = splitPoints(a, b);
          for (const v of extra) poly.push(v);
        }
      }
      for (let k = 2; k < poly.length; k++) {
        const a = poly[0], b = poly[k - 1], c = poly[k];
        if (a === b || b === c || a === c) continue;
        out.push(a, b, c);
      }
    }
    cur = { verts, tris: out };
  }
  return cur;
}

// ---- minimal ZIP writer (stored, no compression) -----------------------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zip(files) {
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const time = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() / 2)) & 0xffff;
  const date = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const data = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data);
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length);
    const dv = new DataView(local.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 0, true);
    dv.setUint16(8, 0, true);
    dv.setUint16(10, time, true);
    dv.setUint16(12, date, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, data.length, true);
    dv.setUint32(22, data.length, true);
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    chunks.push(local, data);
    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    central.push(cd);
    offset += local.length + data.length;
  }
  let cdSize = 0;
  for (const c of central) cdSize += c.length;
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const all = chunks.concat(central, [end]);
  let total = 0;
  for (const c of all) total += c.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of all) { out.set(c, p); p += c.length; }
  return out;
}

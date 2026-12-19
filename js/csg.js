// BSP-tree constructive solid geometry on triangle meshes.
// Meshes are plain objects: { verts: [x,y,z,...], tris: [i,j,k,...] } in millimetres.

const EPS = 1e-5;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function unit(a) {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l < 1e-12 ? [0, 0, 1] : [a[0] / l, a[1] / l, a[2] / l];
}

class Vertex {
  constructor(pos) { this.pos = pos; }
  interpolate(o, t) {
    const a = this.pos, b = o.pos;
    return new Vertex([
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ]);
  }
}

class Plane {
  constructor(n, w) { this.n = n; this.w = w; }
  static fromPoints(a, b, c) {
    const n = unit(cross(sub(b, a), sub(c, a)));
    return new Plane(n, dot(n, a));
  }
  clone() { return new Plane([this.n[0], this.n[1], this.n[2]], this.w); }
  flip() { this.n = [-this.n[0], -this.n[1], -this.n[2]]; this.w = -this.w; }
  splitPolygon(poly, coFront, coBack, front, back) {
    const T = EPS;
    const type = [];
    let polyType = 0;
    for (const v of poly.verts) {
      const t = dot(this.n, v.pos) - this.w;
      const ty = t < -T ? 1 : t > T ? 2 : 0;
      polyType |= ty;
      type.push(ty);
    }
    if (polyType === 0) {
      (dot(this.n, poly.plane.n) > 0 ? coFront : coBack).push(poly);
      return;
    }
    if (polyType === 1) { back.push(poly); return; }
    if (polyType === 2) { front.push(poly); return; }
    const f = [], b = [];
    const n = poly.verts.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ti = type[i], tj = type[j];
      const vi = poly.verts[i], vj = poly.verts[j];
      if (ti !== 1) f.push(vi);
      if (ti !== 2) b.push(vi);
      if ((ti | tj) === 3) {
        const t = (this.w - dot(this.n, vi.pos)) / dot(this.n, sub(vj.pos, vi.pos));
        const v = vi.interpolate(vj, t);
        f.push(v);
        b.push(v);
      }
    }
    if (f.length >= 3) front.push(new Polygon(f));
    if (b.length >= 3) back.push(new Polygon(b));
  }
}

class Polygon {
  constructor(verts) {
    this.verts = verts;
    this.plane = Plane.fromPoints(verts[0].pos, verts[1].pos, verts[2].pos);
  }
  clone() { return new Polygon(this.verts.map((v) => new Vertex(v.pos.slice()))); }
  flip() {
    this.verts.reverse();
    this.plane.flip();
  }
}

class Node {
  constructor(polys) {
    this.plane = null;
    this.front = null;
    this.back = null;
    this.polygons = [];
    if (polys && polys.length) this.build(polys);
  }
  invert() {
    const stack = [this];
    while (stack.length) {
      const n = stack.pop();
      for (const p of n.polygons) p.flip();
      if (n.plane) n.plane.flip();
      const f = n.front, b = n.back;
      n.front = b; n.back = f;
      if (n.front) stack.push(n.front);
      if (n.back) stack.push(n.back);
    }
  }
  clipPolygons(polys) {
    if (!this.plane) return polys.slice();
    let front = [], back = [];
    for (const p of polys) this.plane.splitPolygon(p, front, back, front, back);
    if (this.front) front = this.front.clipPolygons(front);
    if (this.back) back = this.back.clipPolygons(back);
    else back = [];
    return front.concat(back);
  }
  clipTo(bsp) {
    const stack = [this];
    while (stack.length) {
      const n = stack.pop();
      n.polygons = bsp.clipPolygons(n.polygons);
      if (n.front) stack.push(n.front);
      if (n.back) stack.push(n.back);
    }
  }
  allPolygons() {
    const out = [];
    const stack = [this];
    while (stack.length) {
      const n = stack.pop();
      for (const p of n.polygons) out.push(p);
      if (n.front) stack.push(n.front);
      if (n.back) stack.push(n.back);
    }
    return out;
  }
  build(polys) {
    const work = [[this, polys]];
    while (work.length) {
      const [node, list] = work.pop();
      if (!list.length) continue;
      if (!node.plane) node.plane = list[0].plane.clone();
      const front = [], back = [];
      for (const p of list) node.plane.splitPolygon(p, node.polygons, node.polygons, front, back);
      if (front.length) {
        if (!node.front) node.front = new Node();
        work.push([node.front, front]);
      }
      if (back.length) {
        if (!node.back) node.back = new Node();
        work.push([node.back, back]);
      }
    }
  }
}

function meshToPolygons(mesh) {
  const { verts, tris } = mesh;
  const polys = [];
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], b = tris[i + 1], c = tris[i + 2];
    const pa = [verts[a * 3], verts[a * 3 + 1], verts[a * 3 + 2]];
    const pb = [verts[b * 3], verts[b * 3 + 1], verts[b * 3 + 2]];
    const pc = [verts[c * 3], verts[c * 3 + 1], verts[c * 3 + 2]];
    const n = cross(sub(pb, pa), sub(pc, pa));
    if (Math.hypot(n[0], n[1], n[2]) < 1e-10) continue;
    polys.push(new Polygon([new Vertex(pa), new Vertex(pb), new Vertex(pc)]));
  }
  return polys;
}

function polygonsToMesh(polys) {
  const verts = [];
  const tris = [];
  const key = new Map();
  const idOf = (p) => {
    // snap to a 1 micron grid so shared cut edges get bit-identical coordinates
    const q = 1e-3;
    const k = `${Math.round(p[0] / q)},${Math.round(p[1] / q)},${Math.round(p[2] / q)}`;
    let id = key.get(k);
    if (id === undefined) {
      id = verts.length / 3;
      key.set(k, id);
      verts.push(Math.round(p[0] / q) * q, Math.round(p[1] / q) * q, Math.round(p[2] / q) * q);
    }
    return id;
  };
  for (const poly of polys) {
    const ids = poly.verts.map((v) => idOf(v.pos));
    for (let i = 2; i < ids.length; i++) {
      const a = ids[0], b = ids[i - 1], c = ids[i];
      if (a === b || b === c || a === c) continue;
      tris.push(a, b, c);
    }
  }
  return { verts, tris };
}

export function union(a, b) {
  const A = new Node(meshToPolygons(a));
  const B = new Node(meshToPolygons(b));
  A.clipTo(B);
  B.clipTo(A);
  B.invert();
  B.clipTo(A);
  B.invert();
  A.build(B.allPolygons());
  return polygonsToMesh(A.allPolygons());
}

export function subtract(a, b) {
  const A = new Node(meshToPolygons(a));
  const B = new Node(meshToPolygons(b));
  A.invert();
  A.clipTo(B);
  B.clipTo(A);
  B.invert();
  B.clipTo(A);
  B.invert();
  A.build(B.allPolygons());
  A.invert();
  return polygonsToMesh(A.allPolygons());
}

export function intersect(a, b) {
  const A = new Node(meshToPolygons(a));
  const B = new Node(meshToPolygons(b));
  A.invert();
  B.clipTo(A);
  B.invert();
  A.clipTo(B);
  B.clipTo(A);
  A.build(B.allPolygons());
  A.invert();
  return polygonsToMesh(A.allPolygons());
}

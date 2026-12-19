import * as THREE from '../vendor/three.module.js';
import * as Mo from './model.js';
import * as G from './geom.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    try { n[k] = v; } catch (e) { try { n.setAttribute(k, v); } catch (e2) {} }
  }
  for (const k of kids) if (k != null) n.append(k);
  return n;
};

const state = {
  name: 'Untitled model',
  parts: [],
  selected: null,
  tab: 'shape',
  step: 1,
  settings: { material: 'PLA', infill: 20, lineWidth: 0.4, perimeters: 2, bed: [220, 220, 250] },
  metrics: null,
  ref: null,
  vars: [],
};
let engineReady = false;

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0xe9eef3, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 1, 6000);
camera.up.set(0, 0, 1);

scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa6b4, 1.05));
const key = new THREE.DirectionalLight(0xffffff, 2.1);
key.position.set(220, -320, 420);
scene.add(key);
const fill = new THREE.DirectionalLight(0xdfe9f2, 0.9);
fill.position.set(-300, 260, 180);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 0.45);
rim.position.set(0, 380, -200);
scene.add(rim);

const modelMat = new THREE.MeshStandardMaterial({
  color: 0x7ea2bb, roughness: 0.48, metalness: 0.04, flatShading: true,
});
const ghostMat = new THREE.MeshBasicMaterial({
  color: 0xd08b3a, transparent: true, opacity: 0.16, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
});
const refMat = new THREE.MeshStandardMaterial({
  color: 0x9aa6b2, roughness: 0.7, metalness: 0, flatShading: true,
  transparent: true, opacity: 0.45,
});

const PALETTE = [0x6f8fa8, 0xc9a227, 0x4f9d69, 0xb3543f, 0x8e6fb0, 0xd08b3a, 0x3f8f8f, 0x9a7b5a, 0xd06a8a, 0x707a85, 0x2f6f8f, 0xa8b040, 0x7a4f8f, 0xc06a3f, 0x4f8f6a, 0x9f9f4f, 0x6a6ac0];
const COLOR_MODE = /[?&]colors=1/.test(location.search);
const modelGroup = new THREE.Group();
scene.add(modelGroup);
let modelMesh = null;
let ghostMesh = null;
let refMesh = null;
let selBox = null;
const gridGroup = new THREE.Group();
scene.add(gridGroup);

function buildGrid() {
  gridGroup.clear();
  const [bx, by] = state.settings.bed;
  const minor = [], major = [];
  const halfX = bx / 2, halfY = by / 2;
  for (let x = -halfX; x <= halfX + 1e-6; x += 10) {
    const arr = Math.abs(x % 50) < 1e-6 ? major : minor;
    arr.push(x, -halfY, 0, x, halfY, 0);
  }
  for (let y = -halfY; y <= halfY + 1e-6; y += 10) {
    const arr = Math.abs(y % 50) < 1e-6 ? major : minor;
    arr.push(-halfX, y, 0, halfX, y, 0);
  }
  const mk = (arr, color, opacity) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
  };
  gridGroup.add(mk(minor, 0xcdd6df, 0.85));
  gridGroup.add(mk(major, 0xb6c2ce, 1));
  gridGroup.add(mk([
    -halfX, -halfY, 0, halfX, -halfY, 0,
    halfX, -halfY, 0, halfX, halfY, 0,
    halfX, halfY, 0, -halfX, halfY, 0,
    -halfX, halfY, 0, -halfX, -halfY, 0,
  ], 0x8fa0b0, 1));
  requestRender();
}

const cam = { target: new THREE.Vector3(0, 0, 20), radius: 300, theta: -0.9, phi: 0.55 };
function applyCamera() {
  const sp = Math.sin(cam.phi), cp = Math.cos(cam.phi);
  camera.position.set(
    cam.target.x + cam.radius * sp * Math.cos(cam.theta),
    cam.target.y + cam.radius * sp * Math.sin(cam.theta),
    cam.target.z + cam.radius * cp,
  );
  camera.lookAt(cam.target);
  requestRender();
}

let renderQueued = false;
function requestRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    const pr = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    renderer.render(scene, camera);
  });
}

function fitView(keepAngles = true) {
  const b = state.metrics && !state.metrics.empty ? state.metrics.bbox : null;
  if (b) {
    cam.target.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
    const size = Math.max(b.size[0], b.size[1], b.size[2], 10);
    cam.radius = Math.max(60, size * 2.6);
  } else {
    cam.target.set(0, 0, 20);
    cam.radius = 300;
  }
  if (!keepAngles) { cam.theta = -0.9; cam.phi = 0.55; }
  applyCamera();
}

const pointers = new Map();
let lastPinch = 0, lastMid = null;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  lastPinch = 0; lastMid = null;
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    cam.theta -= dx * 0.009;
    cam.phi = Math.min(Math.PI / 2 + 0.5, Math.max(0.05, cam.phi - dy * 0.009));
    applyCamera();
  } else if (pointers.size >= 2) {
    const pts = [...pointers.values()];
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    if (lastPinch > 0 && d > 0) cam.radius = Math.min(4000, Math.max(20, cam.radius * (lastPinch / d)));
    if (lastMid) {
      const k = cam.radius * 0.0016;
      const dir = new THREE.Vector3().subVectors(camera.position, cam.target);
      const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 0, 1)).normalize();
      const up = new THREE.Vector3().crossVectors(right, dir).normalize();
      cam.target.addScaledVector(right, (mid.x - lastMid.x) * k);
      cam.target.addScaledVector(up, (mid.y - lastMid.y) * k);
    }
    lastPinch = d; lastMid = mid;
    applyCamera();
  }
});
const endPointer = (e) => { pointers.delete(e.pointerId); lastPinch = 0; lastMid = null; };
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  cam.radius = Math.min(4000, Math.max(20, cam.radius * Math.exp(e.deltaY * 0.0012)));
  applyCamera();
}, { passive: false });
window.addEventListener('resize', () => requestRender());

let rebuildTimer = null;
let rebuildToken = 0;
let modelRev = 0;
function scheduleRebuild(delay = 60) {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => rebuild(), delay);
}

function meshToGeometry(mesh) {
  const { verts, tris } = mesh;
  const pos = new Float32Array(tris.length * 3);
  for (let i = 0; i < tris.length; i++) {
    const v = tris[i] * 3;
    pos[i * 3] = verts[v];
    pos[i * 3 + 1] = verts[v + 1];
    pos[i * 3 + 2] = verts[v + 2];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function rebuild() {
  if (!engineReady) return;
  const token = ++rebuildToken;
  $('busy').hidden = false;
  setTimeout(() => {
    if (token !== rebuildToken) return;
    let metrics;
    try {
      metrics = Mo.buildModel(state.parts);
    } catch (e) {
      metrics = { empty: true, status: 'error', mesh: { verts: [], tris: [] }, volume: 0, area: 0, triangles: 0 };
    }
    state.metrics = metrics;
    modelRev++;
    state.groups = null;
    if (COLOR_MODE) state.groups = Mo.buildGroups(state.parts);
    if (state.tab === 'model') state.groups = Mo.buildGroups(state.parts);
    updateScene(metrics);
    if (token !== rebuildToken) return;
    $('busy').hidden = true;
    renderAll();
    saveLocal();
  }, 10);
}

function updateScene(metrics) {
  if (modelMesh) { modelGroup.remove(modelMesh); modelMesh.geometry.dispose(); modelMesh = null; }
  for (const child of modelGroup.children.slice()) {
    if (child.userData && child.userData.temp) { modelGroup.remove(child); child.geometry.dispose(); }
  }
  if (ghostMesh) { modelGroup.remove(ghostMesh); ghostMesh.geometry.dispose(); ghostMesh = null; }
  if (selBox) { modelGroup.remove(selBox); selBox = null; }
  const empty = $('empty');
  if (!metrics || metrics.empty || !metrics.mesh.tris.length) {
    if (metrics && metrics.status === 'no-base') empty.textContent = 'The first part has to be an add.';
    else if (state.parts.length) empty.textContent = 'No solid result. A cut may be removing all of it.';
    else empty.textContent = 'Add a shape to begin.';
    empty.hidden = false;
    requestRender();
    return;
  }
  empty.hidden = true;
  if (COLOR_MODE && state.groups) {
    state.groups.forEach((g, i) => {
      if (!g.mesh || !g.mesh.tris.length) return;
      const mat = new THREE.MeshStandardMaterial({ color: PALETTE[i % PALETTE.length], roughness: 0.5, metalness: 0.03, flatShading: true });
      const m = new THREE.Mesh(meshToGeometry(g.mesh), mat);
      m.userData.temp = true;
      modelGroup.add(m);
    });
  } else {
    modelMesh = new THREE.Mesh(meshToGeometry(metrics.mesh), modelMat);
    modelGroup.add(modelMesh);
  }
  const part = state.parts.find((p) => p.id === state.selected);
  if (part) {
    try {
      const pm = Mo.partMesh(part);
      if (pm.mesh.tris.length && part.op !== 'add') {
        ghostMesh = new THREE.Mesh(meshToGeometry(pm.mesh), ghostMat);
        ghostMesh.renderOrder = 2;
        modelGroup.add(ghostMesh);
      }
      const box = new THREE.Box3(
        new THREE.Vector3(pm.bbox.min[0], pm.bbox.min[1], pm.bbox.min[2]),
        new THREE.Vector3(pm.bbox.max[0], pm.bbox.max[1], pm.bbox.max[2]),
      );
      selBox = new THREE.Box3Helper(box, 0xd08b3a);
      modelGroup.add(selBox);
    } catch (e) { /* ghost is decoration only */ }
  }
  requestRender();
}

function renderHud() {
  const m = state.metrics;
  if (!m || m.empty) { $('hud').textContent = ''; $('hud').hidden = true; return; }
  $('hud').hidden = false;
  const s = m.bbox.size;
  $('hud').textContent = `${s[0].toFixed(1)} × ${s[1].toFixed(1)} × ${s[2].toFixed(1)} mm`;
}

let toastTimer = null;
function toast(msg, kind) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'toast' + (kind === 'error' ? ' error' : '');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 4200);
}

function fmt(v) {
  if (v == null || !isFinite(v)) return '';
  return String(Math.round(v * 1000) / 1000);
}

function field(labelText, input) {
  return el('div', { className: 'field' }, el('label', {}, labelText), input);
}

function numInput(value, onInput, opts = {}) {
  const i = el('input', { type: 'number', value: fmt(value), step: opts.step || 0.1, inputMode: 'decimal' });
  const apply = () => {
    const v = parseFloat(i.value);
    if (!isNaN(v)) onInput(v);
  };
  i.addEventListener('focus', () => snapshot());
  i.addEventListener('input', apply);
  i.addEventListener('blur', () => { if (i.value !== '' && !isNaN(parseFloat(i.value))) i.value = fmt(parseFloat(i.value)); });
  return i;
}

const history = [];
function snapshot() {
  try {
    history.push(JSON.stringify({ parts: state.parts, selected: state.selected, name: state.name }));
    if (history.length > 40) history.shift();
    $('btnUndo').disabled = false;
  } catch (e) {}
}
function undo() {
  const last = history.pop();
  if (!last) return;
  const data = JSON.parse(last);
  state.parts = data.parts;
  state.selected = data.selected;
  state.name = data.name;
  $('btnUndo').disabled = history.length === 0;
  rebuild();
  toast('Undone.');
}

function exprInput(value, onChange) {
  const wrap = el('div');
  const i = el('input', { type: 'text', value: value == null ? '' : String(value), inputMode: 'decimal' });
  const hint = el('div', { className: 'sub' });
  hint.style.fontSize = '11px';
  hint.style.marginTop = '2px';
  const showHint = (v) => {
    if (typeof v === 'string' && v !== '') {
      const r = Mo.num(v);
      hint.textContent = isFinite(r) ? '= ' + Math.round(r * 1000) / 1000 + ' mm' : 'check the name';
    } else hint.textContent = '';
  };
  showHint(value);
  const apply = () => {
    const raw = i.value.trim();
    const v = raw === '' ? 0 : (isFinite(Number(raw)) ? Number(raw) : raw);
    onChange(v);
    showHint(v);
  };
  i.addEventListener('focus', () => snapshot());
  i.addEventListener('input', apply);
  wrap.append(i, hint);
  return wrap;
}

function groupList() {
  return Mo.groupNames(state.parts);
}

function selectedPart() {
  return state.parts.find((p) => p.id === state.selected) || null;
}

function selectPart(id) {
  state.selected = id;
  rebuild();
}

function addPart(type) {
  snapshot();
  const p = Mo.makePart(type, {});
  // place new parts in front of the camera target
  p.pos = [Math.round(cam.target.x), Math.round(cam.target.y), Math.round(Mo.heightOf(type, p.params) / 2)];
  state.parts.push(p);
  state.selected = p.id;
  if (window.innerWidth <= 880) setTab('shape');
  rebuild();
}

function setTab(name) {
  state.tab = name;
  if (name === 'model') {
    state.groups = Mo.buildGroups(state.parts);
    state.groupsRev = modelRev;
  }
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('active', b.dataset.tab === name);
  for (const p of document.querySelectorAll('.tab-pane')) p.classList.toggle('active', p.id === 'pane-' + name);
}

function opLabel(op) { return op === 'add' ? 'Add' : op === 'cut' ? 'Cut' : 'Intersect'; }

function renderParts() {
  const chips = () => {
    const box = el('div', { className: 'chips' });
    for (const [k, t] of Object.entries(Mo.TYPES)) {
      const b = el('button', { className: 'chip', textContent: t.label });
      b.addEventListener('click', () => addPart(k));
      box.append(b);
    }
    return box;
  };
  const rows = () => {
    const out = [];
    if (!state.parts.length) out.push(el('p', { className: 'note' }, 'No parts yet.'));
    for (const part of state.parts) {
      const row = el('div', { className: 'part-item' + (part.id === state.selected ? ' sel' : '') });
      row.append(el('span', { className: 'op ' + part.op, textContent: opLabel(part.op) }));
      row.append(el('span', { className: 'nm', textContent: part.name }));
      row.append(el('span', { className: 'ty', textContent: Mo.TYPES[part.type].label }));
      row.addEventListener('click', () => selectPart(part.id));
      out.push(row);
    }
    return out;
  };
  const left = $('partList');
  if (left) {
    left.textContent = '';
    const c = chips();
    c.style.padding = '2px 4px 10px';
    left.append(c);
    for (const r of rows()) left.append(r);
  }
  const pane = $('pane-parts');
  if (pane) {
    pane.textContent = '';
    pane.append(el('div', { className: 'field' }, el('label', {}, 'Add shape'), chips()));
    for (const r of rows()) pane.append(r);
  }
}

function renderShape() {
  const pane = $('pane-shape');
  pane.textContent = '';
  const part = selectedPart();
  if (!part) {
    pane.append(el('p', { className: 'note' }, 'Select a part, or add one from the Parts list.'));
    const chips = el('div', { className: 'chips' });
    for (const [k, t] of Object.entries(Mo.TYPES)) {
      const b = el('button', { className: 'chip', textContent: t.label });
      b.addEventListener('click', () => addPart(k));
      chips.append(b);
    }
    pane.append(el('div', { className: 'field' }, el('label', {}, 'Add shape'), chips));
    return;
  }
  const nameInput = el('input', { type: 'text', value: part.name });
  nameInput.addEventListener('input', () => { part.name = nameInput.value; renderParts(); });
  pane.append(field('Name', nameInput));

  const chips = el('div', { className: 'chips' });
  for (const [k, t] of Object.entries(Mo.TYPES)) {
    const b = el('button', { className: 'chip' + (part.type === k ? ' active' : ''), textContent: t.label });
    b.addEventListener('click', () => {
      snapshot();
      part.type = k;
      part.params = Object.assign({}, Mo.TYPES[k].defaults);
      part.pos = [part.pos[0], part.pos[1], Mo.heightOf(k, part.params) / 2];
      rebuild();
    });
    chips.append(b);
  }
  pane.append(field('Type', chips));

  const seg = el('div', { className: 'seg' });
  for (const op of ['add', 'cut', 'intersect']) {
    const b = el('button', { className: op === part.op ? 'active' : '', textContent: opLabel(op) });
    b.addEventListener('click', () => { snapshot(); part.op = op; rebuild(); });
    seg.append(b);
  }
  pane.append(field('Operation', seg));

  if (part.type === 'text') {
    const t = el('input', { type: 'text', value: part.text || '', placeholder: 'Label text' });
    t.addEventListener('focus', () => snapshot());
    t.addEventListener('input', () => { part.text = t.value; scheduleRebuild(200); });
    pane.append(field('Text', t));
  }

  const rows = el('div', { className: 'row' });
  const fields = Mo.TYPES[part.type].fields;
  fields.forEach(([key, label]) => {
    const inp = exprInput(part.params[key], (v) => {
      const wasOnPlate = Math.abs(part.pos[2] - Mo.heightOf(part.type, part.params) / 2) < 0.05;
      part.params[key] = v;
      if (wasOnPlate) part.pos[2] = Mo.heightOf(part.type, part.params) / 2;
      scheduleRebuild(160);
    });
    rows.append(el('div', { className: 'field' }, el('label', {}, label), inp));
  });
  pane.append(rows);

  const groupInput = el('input', { type: 'text', value: part.group || 'Model', list: 'groupNames' });
  const dl = el('datalist', { id: 'groupNames' });
  for (const g of groupList()) dl.append(el('option', { value: g }));
  groupInput.addEventListener('focus', () => snapshot());
  groupInput.addEventListener('input', () => { part.group = groupInput.value || 'Model'; renderParts(); });
  pane.append(field('Printed part', groupInput));
  pane.append(dl);

  const det = el('input', { type: 'range', min: 16, max: 128, step: 4, value: part.detail });
  const detVal = el('span', { className: 'sub', textContent: String(part.detail) });
  det.addEventListener('input', () => { part.detail = parseInt(det.value, 10); detVal.textContent = det.value; scheduleRebuild(160); });
  const detHead = el('label', {}, 'Detail ');
  detHead.append(detVal);
  pane.append(el('div', { className: 'field' }, detHead, det));

  const acts = el('div', { className: 'actions' });
  const dup = el('button', { className: 'btn', textContent: 'Duplicate' });
  dup.addEventListener('click', () => {
    snapshot();
    const copy = JSON.parse(JSON.stringify(part));
    copy.id = 'p' + Date.now();
    copy.name = part.name + ' copy';
    state.parts.push(copy);
    state.selected = copy.id;
    rebuild();
  });
  const del = el('button', { className: 'btn', textContent: 'Delete' });
  del.addEventListener('click', () => {
    snapshot();
    state.parts = state.parts.filter((p) => p.id !== part.id);
    state.selected = state.parts.length ? state.parts[state.parts.length - 1].id : null;
    rebuild();
  });
  acts.append(dup, del);
  pane.append(acts);
}

function axisRow(axis, value, onSet, step) {
  const row = el('div', { className: 'axis-row' });
  row.append(el('span', { className: 'ax', textContent: axis }));
  const inp = numInput(value, onSet, { step: 0.1 });
  row.append(inp);
  const minus = el('button', { className: 'step', textContent: '−', title: 'Move -' + step });
  const plus = el('button', { className: 'step', textContent: '+', title: 'Move +' + step });
  minus.addEventListener('click', () => { const v = parseFloat(inp.value || '0') - step; inp.value = fmt(v); onSet(v); });
  plus.addEventListener('click', () => { const v = parseFloat(inp.value || '0') + step; inp.value = fmt(v); onSet(v); });
  const btns = el('div', { className: 'step-btns' }, minus, plus);
  row.append(btns);
  return row;
}

function renderPlace() {
  const pane = $('pane-place');
  pane.textContent = '';
  const part = selectedPart();
  if (!part) {
    pane.append(el('p', { className: 'note' }, 'Select a part to move it.'));
    return;
  }
  const steps = el('div', { className: 'chips' });
  for (const s of [0.1, 1, 10]) {
    const b = el('button', { className: 'chip' + (state.step === s ? ' active' : ''), textContent: s + ' mm' });
    b.addEventListener('click', () => { state.step = s; renderPlace(); });
    steps.append(b);
  }
  pane.append(field('Step', steps));

  pane.append(el('label', { className: 'sub' }, 'Position (mm)'));
  ['X', 'Y', 'Z'].forEach((ax, i) => {
    pane.append(axisRow(ax, part.pos[i], (v) => { part.pos[i] = v; scheduleRebuild(90); }, state.step));
  });

  pane.append(el('label', { className: 'sub' }, 'Rotation (degrees)'));
  ['X', 'Y', 'Z'].forEach((ax, i) => {
    pane.append(axisRow(ax, part.rot[i], (v) => { part.rot[i] = v; scheduleRebuild(120); }, 15));
  });

  const acts = el('div', { className: 'actions' });
  const drop = el('button', { className: 'btn', textContent: 'Drop to plate' });
  drop.addEventListener('click', () => {
    try {
      const b = Mo.partBounds(part);
      part.pos[2] = +(part.pos[2] - b.min[2]).toFixed(3);
      rebuild();
    } catch (e) { toast('Could not read the part bounds.', 'error'); }
  });
  const centre = el('button', { className: 'btn', textContent: 'Centre on plate' });
  centre.addEventListener('click', () => { part.pos[0] = 0; part.pos[1] = 0; rebuild(); });
  const rot0 = el('button', { className: 'btn', textContent: 'Reset rotation' });
  rot0.addEventListener('click', () => { part.rot = [0, 0, 0]; rebuild(); });
  acts.append(drop, centre, rot0);
  pane.append(acts);

  const b = safeBounds(part);
  if (b) {
    pane.append(el('p', { className: 'note' }, `Bounds: ${b.size.map((v) => v.toFixed(1)).join(' × ')} mm, lowest point ${b.min[2].toFixed(2)} mm.`));
  }
}

function safeBounds(part) {
  try { return Mo.partBounds(part); } catch (e) { return null; }
}

function renderPrint() {
  const pane = $('pane-print');
  pane.textContent = '';
  const m = state.metrics;
  const s = state.settings;

  const matSel = el('select');
  for (const k of Object.keys(Mo.MATERIALS)) {
    const o = el('option', { value: k, textContent: `${k} — ${Mo.MATERIALS[k]} g/cm3` });
    if (s.material === k) o.selected = true;
    matSel.append(o);
  }
  matSel.addEventListener('change', () => { s.material = matSel.value; renderPrint(); saveLocal(); });
  pane.append(field('Material', matSel));

  const infill = el('input', { type: 'range', min: 0, max: 100, step: 5, value: s.infill });
  const infillVal = el('span', { className: 'sub', textContent: s.infill + '%' });
  infill.addEventListener('input', () => {
    s.infill = parseInt(infill.value, 10);
    infillVal.textContent = s.infill + '%';
    renderPrintNumbers();
    saveLocal();
  });
  const infillHead = el('label', {}, 'Infill ');
  infillHead.append(infillVal);
  pane.append(el('div', { className: 'field' }, infillHead, infill));

  const lw = numInput(s.lineWidth, (v) => { s.lineWidth = v; renderPrint(); saveLocal(); }, { step: 0.05 });
  const per = numInput(s.perimeters, (v) => { s.perimeters = v; renderPrint(); saveLocal(); }, { step: 1 });
  pane.append(el('div', { className: 'row' },
    el('div', { className: 'field' }, el('label', {}, 'Line width'), lw),
    el('div', { className: 'field' }, el('label', {}, 'Perimeters'), per)));

  const bedRow = el('div', { className: 'row' });
  ['X', 'Y', 'Z'].forEach((ax, i) => {
    const inp = numInput(s.bed[i], (v) => { s.bed[i] = v; buildGrid(); renderPrint(); saveLocal(); }, { step: 1 });
    bedRow.append(el('div', { className: 'field' }, el('label', {}, 'Bed ' + ax), inp));
  });
  pane.append(bedRow);

  const numbers = el('div', { className: 'card', id: 'printNumbers' });
  pane.append(numbers);

  const checks = el('div', { className: 'card', id: 'printChecks' });
  checks.append(el('h4', {}, 'Print check'));
  pane.append(checks);

  const exp = el('button', { className: 'btn primary', textContent: 'Export STL' });
  exp.addEventListener('click', exportSTL);
  pane.append(el('div', { className: 'actions' }, exp));

  renderPrintNumbers();
}

function renderPrintNumbers() {
  const m = state.metrics;
  const s = state.settings;
  const numbers = $('printNumbers');
  const checks = $('printChecks');
  if (!numbers) return;
  numbers.textContent = '';
  if (!m || m.empty) {
    numbers.append(el('p', { className: 'note' }, 'Nothing to measure yet.'));
    if (checks) checks.textContent = '';
    return;
  }
  const est = Mo.estimate(m, s);
  numbers.append(el('h4', {}, 'Estimate'));
  numbers.append(el('div', { className: 'big' }, `${est.grams.toFixed(1)} g`));
  numbers.append(el('p', { className: 'note' }, `${est.cm3.toFixed(2)} cm3 of material · ${est.wall.toFixed(1)} mm walls · ${s.infill}% infill · ${s.material} ${est.density} g/cm3`));
  const vol = el('div', { className: 'stat' }, el('span', {}, 'Volume'), el('span', {}, `${(m.volume / 1000).toFixed(2)} cm3`));
  const area = el('div', { className: 'stat' }, el('span', {}, 'Surface'), el('span', {}, `${(m.area / 100).toFixed(1)} cm2`));
  const tri = el('div', { className: 'stat' }, el('span', {}, 'Triangles'), el('span', {}, String(m.triangles)));
  numbers.append(vol, area, tri);
  numbers.append(el('p', { className: 'note' }, 'Estimated from volume and infill. Your slicer’s own figure is the exact one.'));

  if (checks) {
    checks.textContent = '';
    const list = Mo.warnings(state.parts, m, s);
    if (!list.length) {
      checks.append(el('div', { className: 'msg ok' }, 'Watertight and inside the bed.'));
    } else {
      for (const w of list) checks.append(el('div', { className: 'msg ' + w.level }, w.text));
    }
  }
}

function renderMeasure() {
  const pane = $('pane-measure');
  pane.textContent = '';
  const m = state.metrics;

  const model = el('div', { className: 'card' });
  model.append(el('h4', {}, 'Model'));
  if (!m || m.empty) {
    model.append(el('p', { className: 'note' }, 'No solid yet.'));
  } else {
    const s = m.bbox.size;
    model.append(el('div', { className: 'stat' }, el('span', {}, 'Size'), el('span', {}, `${s[0].toFixed(2)} × ${s[1].toFixed(2)} × ${s[2].toFixed(2)} mm`)));
    model.append(el('div', { className: 'stat' }, el('span', {}, 'Lowest point'), el('span', {}, `${m.bbox.min[2].toFixed(2)} mm`)));
    model.append(el('div', { className: 'stat' }, el('span', {}, 'Volume'), el('span', {}, `${(m.volume / 1000).toFixed(2)} cm3`)));
    model.append(el('div', { className: 'stat' }, el('span', {}, 'Watertight'), el('span', {}, m.watertight ? 'Yes' : `No (${m.open} open edges)`)));
    model.append(el('div', { className: 'stat' }, el('span', {}, 'Triangles'), el('span', {}, String(m.triangles))));
  }
  pane.append(model);

  const part = selectedPart();
  const pc = el('div', { className: 'card' });
  pc.append(el('h4', {}, 'Selected part'));
  if (!part) {
    pc.append(el('p', { className: 'note' }, 'Select a part.'));
  } else {
    const b = safeBounds(part);
    pc.append(el('div', { className: 'stat' }, el('span', {}, 'Part'), el('span', {}, part.name)));
    if (b) {
      pc.append(el('div', { className: 'stat' }, el('span', {}, 'Size'), el('span', {}, `${b.size.map((v) => v.toFixed(2)).join(' × ')} mm`)));
      pc.append(el('div', { className: 'stat' }, el('span', {}, 'Centre'), el('span', {}, `${Mo.posOf(part).map((v) => v.toFixed(2)).join(', ')}`)));
      pc.append(el('div', { className: 'stat' }, el('span', {}, 'Bounds'), el('span', {}, `${b.min.map((v) => v.toFixed(1)).join(', ')} → ${b.max.map((v) => v.toFixed(1)).join(', ')}`)));
    }
  }
  pane.append(pc);

  if (state.parts.length >= 2) {
    const dc = el('div', { className: 'card' });
    dc.append(el('h4', {}, 'Distance between parts'));
    const selA = el('select'), selB = el('select');
    for (const p of state.parts) {
      selA.append(el('option', { value: p.id, textContent: p.name }));
      selB.append(el('option', { value: p.id, textContent: p.name }));
    }
    const a0 = state.parts[0], b0 = state.parts[1] || state.parts[0];
    selA.value = state.measureA || a0.id;
    selB.value = state.measureB || b0.id;
    const out = el('div');
    const update = () => {
      state.measureA = selA.value; state.measureB = selB.value;
      const pa = state.parts.find((p) => p.id === selA.value);
      const pb = state.parts.find((p) => p.id === selB.value);
      out.textContent = '';
      if (!pa || !pb) return;
      const pA = Mo.posOf(pa), pB = Mo.posOf(pb);
      const dx = pB[0] - pA[0], dy = pB[1] - pA[1], dz = pB[2] - pA[2];
      out.append(el('div', { className: 'stat' }, el('span', {}, 'ΔX'), el('span', {}, dx.toFixed(2) + ' mm')));
      out.append(el('div', { className: 'stat' }, el('span', {}, 'ΔY'), el('span', {}, dy.toFixed(2) + ' mm')));
      out.append(el('div', { className: 'stat' }, el('span', {}, 'ΔZ'), el('span', {}, dz.toFixed(2) + ' mm')));
      out.append(el('div', { className: 'stat' }, el('span', {}, 'Centre distance'), el('span', {}, Math.hypot(dx, dy, dz).toFixed(2) + ' mm')));
    };
    selA.addEventListener('change', update);
    selB.addEventListener('change', update);
    dc.append(el('div', { className: 'row' }, el('div', { className: 'field' }, el('label', {}, 'From'), selA), el('div', { className: 'field' }, el('label', {}, 'To'), selB)));
    dc.append(out);
    update();
    pane.append(dc);
  }

  const rc = el('div', { className: 'card' });
  rc.append(el('h4', {}, 'STL file check'));
  rc.append(el('p', { className: 'note' }, 'Open an STL to read its size, volume and whether it is watertight.'));
  const btn = el('button', { className: 'btn', textContent: 'Open an STL' });
  btn.addEventListener('click', () => $('fileStl').click());
  rc.append(el('div', { className: 'actions' }, btn));
  if (state.ref) {
    const r = state.ref;
    rc.append(el('div', { className: 'stat' }, el('span', {}, 'File'), el('span', {}, r.name)));
    rc.append(el('div', { className: 'stat' }, el('span', {}, 'Size'), el('span', {}, `${r.size.map((v) => v.toFixed(2)).join(' × ')} mm`)));
    rc.append(el('div', { className: 'stat' }, el('span', {}, 'Volume'), el('span', {}, `${(r.volume / 1000).toFixed(2)} cm3`)));
    rc.append(el('div', { className: 'stat' }, el('span', {}, 'Triangles'), el('span', {}, String(r.triangles))));
    rc.append(el('div', { className: 'stat' }, el('span', {}, 'Watertight'), el('span', {}, r.watertight ? 'Yes' : `No (${r.open} open edges)`)));
    const clr = el('button', { className: 'btn', textContent: 'Clear' });
    clr.addEventListener('click', () => { state.ref = null; showRef(); renderMeasure(); });
    rc.append(el('div', { className: 'actions' }, clr));
  }
  pane.append(rc);
}

function applyVars() {
  Mo.setVars(state.vars);
}

function renderModel() {
  const pane = $('pane-model');
  if (!pane) return;
  pane.textContent = '';

  const varCard = el('div', { className: 'card' });
  varCard.append(el('h4', {}, 'Variables'));
  varCard.append(el('p', { className: 'note' }, 'Any size can be a number or a name from this list.'));
  for (const v of state.vars) {
    const row = el('div', { className: 'var-row' });
    const nm = el('input', { type: 'text', value: v.name, placeholder: 'name' });
    nm.className = 'var-name';
    const val = el('input', { type: 'text', value: String(v.value), placeholder: 'value' });
    val.className = 'var-value';
    nm.addEventListener('focus', () => snapshot());
    val.addEventListener('focus', () => snapshot());
    nm.addEventListener('input', () => { v.name = nm.value.trim(); applyVars(); scheduleRebuild(240); });
    val.addEventListener('input', () => {
      const raw = val.value.trim();
      v.value = isFinite(Number(raw)) && raw !== '' ? Number(raw) : raw;
      applyVars();
      scheduleRebuild(240);
    });
    const del = el('button', { className: 'var-del', textContent: '×' });
    del.addEventListener('click', () => {
      snapshot();
      state.vars = state.vars.filter((x) => x !== v);
      applyVars();
      renderModel();
      rebuild();
    });
    row.append(nm, val, del);
    varCard.append(row);
  }
  const addVar = el('button', { className: 'btn small', textContent: 'Add variable' });
  addVar.addEventListener('click', () => {
    snapshot();
    state.vars.push({ name: 'value' + (state.vars.length + 1), value: 10 });
    renderModel();
  });
  varCard.append(el('div', { className: 'actions' }, addVar));
  pane.append(varCard);

  const groups = state.groups || [];
  const gc = el('div', { className: 'card' });
  gc.append(el('h4', {}, 'Printed parts'));
  if (!groups.length) gc.append(el('p', { className: 'note' }, 'No parts yet.'));
  for (const g of groups) {
    const row = el('div', { className: 'group-row' });
    const info = el('div', { className: 'group-info' });
    info.append(el('div', { className: 'group-name' }, g.name));
    if (!g.empty) {
      info.append(el('div', { className: 'sub' }, `${g.bbox.size.map((v) => v.toFixed(1)).join(' × ')} mm · ${(g.volume / 1000).toFixed(2)} cm3${g.watertight ? '' : ' · not watertight'}`));
    } else {
      info.append(el('div', { className: 'sub' }, 'empty'));
    }
    const btn = el('button', { className: 'btn small', textContent: 'STL' });
    btn.addEventListener('click', () => exportGroup(g.name));
    row.append(info, btn);
    gc.append(row);
  }
  const all = el('button', { className: 'btn primary', textContent: 'Export all parts (ZIP)' });
  all.addEventListener('click', exportParts);
  gc.append(el('div', { className: 'actions' }, all));
  pane.append(gc);
}

function exportGroup(name) {
  const groups = Mo.buildGroups(state.parts);
  const g = groups.find((x) => x.name === name);
  if (!g || g.empty) { toast('That part is empty.', 'error'); return; }
  if (!g.watertight) { toast(`"${name}" is not watertight (${g.open} open edges).`, 'error'); return; }
  download(G.toBinarySTL(g.mesh, name), slug(name) + '.stl', 'model/stl');
  toast('STL exported.');
}

function exportParts() {
  const groups = Mo.buildGroups(state.parts);
  const usable = groups.filter((g) => !g.empty);
  if (!usable.length) { toast('Nothing to export yet.', 'error'); return; }
  const bad = usable.filter((g) => !g.watertight);
  if (bad.length) { toast(`Not watertight: ${bad.map((g) => g.name).join(', ')}`, 'error'); return; }
  const files = usable.map((g) => ({ name: slug(g.name) + '.stl', data: new Uint8Array(G.toBinarySTL(g.mesh, g.name)) }));
  download(G.zip(files), slug(state.name) + '-parts.zip', 'application/zip');
  toast(`${files.length} STL files exported.`);
}

function renderAll() {
  renderParts();
  renderShape();
  renderPlace();
  renderPrint();
  renderMeasure();
  renderHud();
  if (state.tab === 'model') renderModel();
}

function slug(s) {
  return (s || 'model').trim().replace(/[^\w\u0600-\u06FF\- ]+/g, '').replace(/\s+/g, '-').toLowerCase() || 'model';
}

function download(data, filename, type) {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
}

function exportSTL() {
  const m = state.metrics;
  if (!m || m.empty || !m.mesh.tris.length) {
    toast('Nothing to export yet.', 'error');
    return;
  }
  if (!m.watertight) {
    toast(`Not watertight: ${m.open} open edges.`, 'error');
    return;
  }
  const buf = G.toBinarySTL(m.mesh, state.name);
  download(buf, slug(state.name) + '.stl', 'model/stl');
  toast('STL exported.');
}

function saveProject() {
  const data = { app: 'print-studio', version: 1, name: state.name, parts: state.parts, settings: state.settings, vars: state.vars };
  download(JSON.stringify(data, null, 2), slug(state.name) + '.json', 'application/json');
  toast('Project saved.');
}

function loadProject(text) {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.parts)) throw new Error('Not a Print Studio project');
  state.name = data.name || 'Untitled model';
  state.parts = data.parts.map((p) => Object.assign({}, p, { id: 'p' + (Date.now() + Math.random()).toString(36).slice(-6) }));
  state.settings = Object.assign(state.settings, data.settings || {});
  state.vars = data.vars || [];
  applyVars();
  state.selected = state.parts.length ? state.parts[0].id : null;
  buildGrid();
  rebuild();
  toast('Project opened.');
}

const STORE_KEY = 'printstudio.v1';
let saveTimer = null;
function saveLocal() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ name: state.name, parts: state.parts, settings: state.settings, vars: state.vars }));
    } catch (e) { /* storage may be unavailable */ }
  }, 400);
}

function restoreLocal() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.parts) || !data.parts.length) return false;
    state.name = data.name || 'Untitled model';
    state.parts = data.parts;
    state.settings = Object.assign(state.settings, data.settings || {});
    state.vars = data.vars || [];
    state.selected = state.parts[0].id;
    return true;
  } catch (e) { return false; }
}

function checkSTLFile(file) {
  file.arrayBuffer().then((buf) => {
    let mesh;
    try {
      mesh = G.fromSTL(buf);
    } catch (e) {
      toast('That file is not an STL.', 'error');
      return;
    }
    if (!mesh.tris.length) { toast('No triangles in that file.', 'error'); return; }
    const w = G.weld(mesh, 1e-3);
    const rep = G.manifold(w);
    const b = G.bbox(w);
    state.ref = {
      name: file.name,
      size: b.size,
      volume: G.volume(w),
      triangles: rep.triangles,
      watertight: rep.watertight,
      open: rep.open,
      mesh: w,
    };
    showRef();
    setTab('measure');
    renderMeasure();
    toast(rep.watertight ? 'File is watertight.' : `File has ${rep.open} open edges.`, rep.watertight ? '' : 'error');
  }).catch(() => toast('Could not read that file.', 'error'));
}

function showRef() {
  if (refMesh) { scene.remove(refMesh); refMesh.geometry.dispose(); refMesh = null; }
  if (state.ref) {
    refMesh = new THREE.Mesh(meshToGeometry(state.ref.mesh), refMat);
    scene.add(refMesh);
  }
  requestRender();
}

function wireUI() {
  $('btnExport').addEventListener('click', exportSTL);
  $('btnUndo').addEventListener('click', undo);
  $('btnMenu').addEventListener('click', (e) => {
    e.stopPropagation();
    $('menu').hidden = !$('menu').hidden;
  });
  document.addEventListener('click', () => { $('menu').hidden = true; });
  $('menu').addEventListener('click', (e) => {
    const act = e.target.dataset && e.target.dataset.act;
    if (!act) return;
    $('menu').hidden = true;
    if (act === 'save') saveProject();
    if (act === 'open') $('fileProject').click();
    if (act === 'import') $('fileStl').click();
    if (act === 'new') {
      snapshot();
      state.parts = [];
      state.selected = null;
      state.name = 'Untitled model';
      rebuild();
    }
  });
  for (const b of document.querySelectorAll('#tabs button')) {
    b.addEventListener('click', () => setTab(b.dataset.tab));
  }
  for (const b of document.querySelectorAll('.preset-row button')) {
    b.addEventListener('click', () => {
      snapshot();
      state.vars = (Mo.PRESETS[b.dataset.preset].vars || []).map((v) => Object.assign({}, v));
      applyVars();
      state.parts = Mo.PRESETS[b.dataset.preset]();
      state.parts.forEach((p, i) => { p.id = 'p' + (Date.now() + i).toString(36) + i; });
      state.selected = state.parts[0].id;
      state.name = b.textContent;
      if (window.innerWidth <= 880) setTab('shape');
      rebuild();
      setTimeout(() => fitView(false), 260);
    });
  }
  for (const b of document.querySelectorAll('.views button')) {
    b.addEventListener('click', () => {
      const v = b.dataset.view;
      if (v === 'iso') { cam.theta = -0.9; cam.phi = 0.55; fitView(); }
      if (v === 'top') { cam.theta = -Math.PI / 2; cam.phi = 0.02; fitView(); }
      if (v === 'front') { cam.theta = -Math.PI / 2; cam.phi = Math.PI / 2 - 0.02; fitView(); }
      if (v === 'right') { cam.theta = 0; cam.phi = Math.PI / 2 - 0.02; fitView(); }
      if (v === 'fit') fitView();
      applyCamera();
    });
  }
  $('fileProject').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    f.text().then((t) => {
      try { loadProject(t); } catch (err) { toast('That file is not a Print Studio project.', 'error'); }
    });
    e.target.value = '';
  });
  $('fileStl').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) checkSTLFile(f);
    e.target.value = '';
  });
  // long press / double tap on a part name renames it: handled in the shape tab.
  window.addEventListener('beforeunload', () => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ name: state.name, parts: state.parts, settings: state.settings, vars: state.vars })); } catch (e) {}
  });
}

async function start() {
  wireUI();
  buildGrid();
  applyCamera();
  requestRender();
  $('busy').hidden = false;
  $('empty').textContent = 'Loading the solid modeller…';
  try {
    await Mo.initEngine();
    await Mo.initFont('./vendor/font.ttf');
  } catch (e) {
    $('empty').textContent = 'The solid modeller did not load.';
    $('busy').hidden = true;
    return;
  }
  engineReady = true;
  $('busy').hidden = true;
  restoreLocal();
  applyVars();
  if (!state.parts.length) {
    state.vars = (Mo.PRESETS.organ.vars || []).map((v) => Object.assign({}, v));
    applyVars();
    state.parts = Mo.PRESETS.organ();
    state.selected = state.parts[0].id;
    state.name = 'Hollow organ';
  }
  rebuild();
  setTimeout(() => fitView(false), 120);
}

start();

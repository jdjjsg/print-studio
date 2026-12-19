// The Eye & Retina Histology - a teaching model.
// Every dimension comes from the variable table; every printed part is a group.

import { makePart } from './model.js';

export const eyeVars = () => [
  { name: 'eye_d', value: 200, note: 'Eye diameter' },
  { name: 'base_x', value: 460, note: 'Base length' },
  { name: 'base_y', value: 200, note: 'Base width' },
  { name: 'base_z', value: 40, note: 'Base thickness' },
  { name: 'total_h', value: 300, note: 'Overall height' },
  { name: 'wall', value: 6, note: 'Sclera wall' },
  { name: 'shell', value: 3, note: 'Choroid and retina thickness' },
  { name: 'fit', value: 0.3, note: 'Fit clearance' },
  { name: 'cornea_r', value: 45, note: 'Cornea radius' },
  { name: 'cornea_apex', value: 15, note: 'Cornea bulge' },
  { name: 'pupil_d', value: 30, note: 'Pupil diameter' },
  { name: 'iris_d', value: 50, note: 'Iris diameter' },
  { name: 'nerve_d', value: 26, note: 'Optic nerve diameter' },
  { name: 'cut_x', value: 0, note: 'Cut-away front edge' },
  { name: 'bed', value: 220, note: 'Printer bed' },
  { name: 'seg', value: 'base_x/3', note: 'Base segment length' },
  { name: 'text_h', value: 5, note: 'Label cap height' },
  { name: 'text_d', value: 1, note: 'Label depth' },
  { name: 'eye_z', value: 'total_h - eye_d/2', note: 'Eye centre height' },
  { name: 'xc', value: 'eye_d/2 + cornea_apex - cornea_r', note: 'Cornea centre' },
  { name: 'xj', value: '((eye_d/2)*(eye_d/2) + xc*xc - cornea_r*cornea_r)/(2*xc)', note: 'Cornea joint' },
  { name: 'r_open', value: 'Math.sqrt((eye_d/2)*(eye_d/2) - xj*xj)', note: 'Opening radius' },
  { name: 'cradle_r', value: 'eye_d/2 + 12', note: 'Cradle outer radius' },
  { name: 'cradle_top', value: 'eye_z - 70', note: 'Cradle rim height' },
];

export function eyeParts() {
  const P = (group, extra) => Object.assign({ group }, extra);
  const parts = [];
  const add = (p) => parts.push(p);
  const seg = 'seg';

  // ---------- Base: three segments that key together ----------
  // Left segment: plate with a slot at its inner end
  add(makePart('box', P('Base left', { name: 'Plate', params: { w: 'seg', d: 'base_y', h: 'base_z' }, pos: ['-seg', 0, 'base_z/2'] })));
  add(makePart('box', P('Base left', { name: 'Slot', op: 'cut', params: { w: '12 + 2*fit', d: '40 + 2*fit', h: '20 + 2*fit' }, pos: ['-seg/2 - 6', 0, 20] })));
  // Right segment: mirror of the left
  add(makePart('box', P('Base right', { name: 'Plate', params: { w: 'seg', d: 'base_y', h: 'base_z' }, pos: ['seg', 0, 'base_z/2'] })));
  add(makePart('box', P('Base right', { name: 'Slot', op: 'cut', params: { w: '12 + 2*fit', d: '40 + 2*fit', h: '20 + 2*fit' }, pos: ['seg/2 + 6', 0, 20] })));
  // Middle segment: plate, two tongues, pedestal and cradle
  add(makePart('box', P('Base centre', { name: 'Plate', params: { w: 'seg', d: 'base_y', h: 'base_z' }, pos: [0, 0, 'base_z/2'] })));
  add(makePart('box', P('Base centre', { name: 'Tongue left', params: { w: 12, d: 40, h: 20 }, pos: ['-seg/2 - 6', 0, 20] })));
  add(makePart('box', P('Base centre', { name: 'Tongue right', params: { w: 12, d: 40, h: 20 }, pos: ['seg/2 + 6', 0, 20] })));
  add(makePart('cone', P('Base centre', { name: 'Pedestal', params: { dia: 140, dia2: 100, h: 60 }, pos: [0, 0, 'base_z + 30'] })));
  add(makePart('sphere', P('Base centre', { name: 'Cradle', params: { dia: '2*cradle_r' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('sphere', P('Base centre', { name: 'Cradle hollow', op: 'cut', params: { dia: 'eye_d + 2*fit' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('box', P('Base centre', { name: 'Cradle trim', op: 'cut', params: { w: 400, d: 400, h: 200 }, pos: [0, 0, 'cradle_top + 100'] })));

  // ---------- Eyeball, cut away to show the inside ----------
  const wedge = (group, name) => makePart('box', P(group, { name: name, op: 'cut', params: { w: 420, d: 220, h: 420 }, pos: ['cut_x + 210', -110, 'eye_z'] }));
  add(makePart('sphere', P('Sclera', { name: 'Sclera', params: { dia: 'eye_d' }, pos: [0, 0, 'eye_z'], detail: 128 })));
  add(makePart('sphere', P('Sclera', { name: 'Sclera hollow', op: 'cut', params: { dia: 'eye_d - 2*wall' }, pos: [0, 0, 'eye_z'], detail: 128 })));
  add(makePart('cylinder', P('Sclera', { name: 'Front opening', op: 'cut', params: { dia: '2*r_open', h: 60 }, pos: ['xj + 30', 0, 'eye_z'], rot: [0, 90, 0], detail: 96 })));
  add(makePart('cylinder', P('Sclera', { name: 'Nerve hole', op: 'cut', params: { dia: 'nerve_d + fit', h: 40 }, pos: [-95, 0, 'eye_z'], rot: [0, 90, 0], detail: 64 })));
  add(wedge('Sclera', 'Cut-away'));

  add(makePart('sphere', P('Cornea', { name: 'Cornea', params: { dia: '2*cornea_r' }, pos: ['xc', 0, 'eye_z'], detail: 96 })));
  add(makePart('box', P('Cornea', { name: 'Cornea trim', op: 'cut', params: { w: 200, d: 400, h: 400 }, pos: ['xj - 100', 0, 'eye_z'] })));
  add(wedge('Cornea', 'Cornea section'));

  add(makePart('tube', P('Iris', { name: 'Iris', params: { dia: 'iris_d', dia2: 'pupil_d', h: 3 }, pos: [79.5, 0, 'eye_z'], rot: [0, 90, 0], detail: 64 })));
  add(wedge('Iris', 'Iris section'));
  add(makePart('ellipsoid', P('Lens', { name: 'Lens', params: { dx: 16, dy: 36, dz: 36 }, pos: [70, 0, 'eye_z'], detail: 64 })));
  add(wedge('Lens', 'Lens section'));
  add(makePart('torus', P('Ciliary body', { name: 'Ciliary body', params: { dia: 66, dia2: 8 }, pos: [76, 0, 'eye_z'], rot: [0, 90, 0], detail: 72 })));
  add(wedge('Ciliary body', 'Ciliary section'));
  add(makePart('cylinder', P('Optic nerve', { name: 'Optic nerve', params: { dia: 'nerve_d', h: 117 }, pos: [-151.5, 0, 'eye_z'], rot: [0, 90, 0], detail: 64 })));

  add(makePart('sphere', P('Vitreous', { name: 'Vitreous', params: { dia: 'eye_d - 2*wall - 4*shell - 1.2' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('sphere', P('Vitreous', { name: 'Vitreous cavity', op: 'cut', params: { dia: 'eye_d - 2*wall - 4*shell - 5.2' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('box', P('Vitreous', { name: 'Vitreous front', op: 'cut', params: { w: 120, d: 400, h: 400 }, pos: [122, 0, 'eye_z'] })));
  add(wedge('Vitreous', 'Vitreous cut-away'));

  add(makePart('sphere', P('Retina', { name: 'Retina', params: { dia: 'eye_d - 2*wall - 2*shell - 1.2' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('sphere', P('Retina', { name: 'Retina hollow', op: 'cut', params: { dia: 'eye_d - 2*wall - 4*shell - 0.6' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('cylinder', P('Retina', { name: 'Retina front', op: 'cut', params: { dia: '2*r_open - 2', h: 40 }, pos: ['xj + 20', 0, 'eye_z'], rot: [0, 90, 0], detail: 96 })));
  add(makePart('cylinder', P('Retina', { name: 'Retina nerve hole', op: 'cut', params: { dia: 'nerve_d + fit', h: 40 }, pos: [-95, 0, 'eye_z'], rot: [0, 90, 0], detail: 64 })));
  add(wedge('Retina', 'Retina cut-away'));

  add(makePart('sphere', P('Choroid', { name: 'Choroid', params: { dia: 'eye_d - 2*wall - 0.6' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('sphere', P('Choroid', { name: 'Choroid hollow', op: 'cut', params: { dia: 'eye_d - 2*wall - 2*shell - 0.6' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('cylinder', P('Choroid', { name: 'Choroid front', op: 'cut', params: { dia: '2*r_open - 2', h: 40 }, pos: ['xj + 20', 0, 'eye_z'], rot: [0, 90, 0], detail: 96 })));
  add(makePart('cylinder', P('Choroid', { name: 'Choroid nerve hole', op: 'cut', params: { dia: 'nerve_d + fit', h: 40 }, pos: [-95, 0, 'eye_z'], rot: [0, 90, 0], detail: 64 })));
  add(wedge('Choroid', 'Choroid cut-away'));

  // ---------- Retina histology block ----------
  const layers = ['Pigment epithelium', 'Photoreceptors', 'Bipolar cells', 'Ganglion cells', 'Nerve fibres', 'Inner limiting'];
  for (let k = 0; k < layers.length; k++) {
    add(makePart('box', P('Retina block', { name: 'Layer ' + (k + 1), params: { w: 90, d: 70 - 8 * k, h: 6 }, pos: [150, 4 * k, 'base_z + 3 + ' + (6 * k)] })));
    add(makePart('text', P('Retina block', {
      name: layers[k] + ' label',
      text: layers[k].toUpperCase(),
      op: 'cut',
      params: { size: 'text_h', depth: 'text_d' },
      pos: [150, -31 + 8 * k, 'base_z + ' + (6 * (k + 1) - 1)],
    })));
  }
  for (let i = 0; i < 12; i++) {
    const x = 114 + i * 6.6;
    if (i % 3 === 2) {
      add(makePart('cone', P('Retina block', { name: 'Cone ' + i, params: { dia: 3.2, dia2: 1, h: 6 }, pos: [x, -23, 'base_z + 15'], detail: 32 })));
    } else {
      add(makePart('cylinder', P('Retina block', { name: 'Rod ' + i, params: { dia: 2.2, h: 7 }, pos: [x, -23, 'base_z + 15.5'], detail: 24 })));
    }
  }

  add(makePart('box', P('Top label', { name: 'Label plate', params: { w: 140, d: 24, h: 5 }, pos: [0, -86, 'base_z + 2.5'] })));
  add(makePart('text', P('Top label', { name: 'Title', text: 'THE EYE & RETINA', params: { size: 6, depth: 'text_d' }, pos: [0, -86, 'base_z + 5'] })));

  add(makePart('box', P('Name plate', { name: 'Name plate', params: { w: 140, d: 24, h: 5 }, pos: [0, 86, 'base_z + 2.5'] })));
  add(makePart('text', P('Name plate', { name: 'Name text', text: 'HISTOLOGY TEACHING MODEL', params: { size: 'text_h', depth: 'text_d' }, pos: [0, 86, 'base_z + 5'] })));

  add(makePart('box', P('Key plate', { name: 'Key plate', params: { w: 145, d: 90, h: 5 }, pos: ['-seg', 0, 'base_z + 2.5'] })));
  const keyLines = [
    '1 CORNEA  2 IRIS  3 LENS',
    '4 CILIARY BODY  5 SCLERA',
    '6 CHOROID  7 RETINA  8 VITREOUS',
    '9 FOVEA CENTRALIS  10 OPTIC NERVE',
    '11 GANGLION  12 BIPOLAR',
    '13 PHOTORECEPTORS',
  ];
  keyLines.forEach((line, i) => {
    add(makePart('text', P('Key plate', { name: 'Key line ' + (i + 1), text: line, op: 'cut', params: { size: 'text_h', depth: 'text_d' }, pos: ['-seg', -30 + i * 12, 'base_z + 4'] })));
  });

  add(makePart('box', P('Button panel', { name: 'Panel', params: { w: 100, d: 28, h: 6 }, pos: ['seg', 84, 'base_z + 3'] })));
  [-30, 0, 30].forEach((dx, i) => {
    add(makePart('cylinder', P('Button panel', { name: 'Button ' + (i + 1), params: { dia: 18, h: 6 }, pos: ['seg + ' + dx, 84, 'base_z + 9'], detail: 48 })));
  });

  return parts;
}

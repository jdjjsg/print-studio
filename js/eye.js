// Educational eye model with a retina histology block.
// Every dimension comes from the variable table, so changing one number
// rebuilds the whole model. Each printed part is its own group.

import { makePart } from './model.js';

export const eyeVars = () => [
  { name: 'eye_d', value: 200, note: 'Eye diameter' },
  { name: 'base_x', value: 460, note: 'Base length' },
  { name: 'base_y', value: 200, note: 'Base width' },
  { name: 'base_z', value: 40, note: 'Base thickness' },
  { name: 'total_h', value: 300, note: 'Overall height' },
  { name: 'wall', value: 6, note: 'Sclera wall' },
  { name: 'shell', value: 3, note: 'Choroid and retina thickness' },
  { name: 'fit', value: 0.4, note: 'Fit clearance' },
  { name: 'cornea_r', value: 45, note: 'Cornea radius' },
  { name: 'cornea_apex', value: 15, note: 'Cornea bulge' },
  { name: 'pupil_d', value: 30, note: 'Pupil diameter' },
  { name: 'iris_d', value: 60, note: 'Iris diameter' },
  { name: 'nerve_d', value: 26, note: 'Optic nerve diameter' },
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

  add(makePart('box', P('Base', { name: 'Plate', params: { w: 'base_x', d: 'base_y', h: 'base_z' }, pos: [0, 0, 'base_z/2'] })));
  add(makePart('cone', P('Base', { name: 'Pedestal', params: { dia: 140, dia2: 100, h: 60 }, pos: [0, 0, 'base_z + 30'] })));
  add(makePart('sphere', P('Base', { name: 'Cradle', params: { dia: '2*cradle_r' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('sphere', P('Base', { name: 'Cradle hollow', op: 'cut', params: { dia: 'eye_d + 0.6' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('box', P('Base', { name: 'Cradle trim', op: 'cut', params: { w: 400, d: 400, h: 200 }, pos: [0, 0, 'cradle_top + 100'] })));

  add(makePart('sphere', P('Sclera', { name: 'Sclera', params: { dia: 'eye_d' }, pos: [0, 0, 'eye_z'], detail: 112 })));
  add(makePart('sphere', P('Sclera', { name: 'Sclera hollow', op: 'cut', params: { dia: 'eye_d - 2*wall' }, pos: [0, 0, 'eye_z'], detail: 112 })));
  add(makePart('cylinder', P('Sclera', { name: 'Front opening', op: 'cut', params: { dia: '2*r_open', h: 60 }, pos: ['xj + 30', 0, 'eye_z'], rot: [0, 90, 0], detail: 96 })));
  add(makePart('cylinder', P('Sclera', { name: 'Nerve hole', op: 'cut', params: { dia: 'nerve_d + fit', h: 40 }, pos: [-95, 0, 'eye_z'], rot: [0, 90, 0], detail: 64 })));

  add(makePart('sphere', P('Cornea', { name: 'Cornea', params: { dia: '2*cornea_r' }, pos: ['xc', 0, 'eye_z'], detail: 96 })));
  add(makePart('box', P('Cornea', { name: 'Cornea trim', op: 'cut', params: { w: 200, d: 400, h: 400 }, pos: ['xj - 100', 0, 'eye_z'] })));

  add(makePart('tube', P('Iris', { name: 'Iris', params: { dia: 50, dia2: 'pupil_d', h: 3 }, pos: [79.5, 0, 'eye_z'], rot: [0, 90, 0], detail: 64 })));
  add(makePart('ellipsoid', P('Lens', { name: 'Lens', params: { dx: 16, dy: 36, dz: 36 }, pos: [70, 0, 'eye_z'], detail: 64 })));
  add(makePart('sphere', P('Vitreous', { name: 'Vitreous', params: { dia: 'eye_d - 2*wall - 4*shell - 1.2' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('box', P('Vitreous', { name: 'Vitreous front', op: 'cut', params: { w: 120, d: 400, h: 400 }, pos: [122, 0, 'eye_z'] })));

  add(makePart('sphere', P('Retina', { name: 'Retina', params: { dia: 'eye_d - 2*wall - 2*shell - 1.2' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('sphere', P('Retina', { name: 'Retina hollow', op: 'cut', params: { dia: 'eye_d - 2*wall - 4*shell - 0.6' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('cylinder', P('Retina', { name: 'Retina front', op: 'cut', params: { dia: '2*r_open - 2', h: 40 }, pos: ['xj + 20', 0, 'eye_z'], rot: [0, 90, 0], detail: 96 })));
  add(makePart('cylinder', P('Retina', { name: 'Retina nerve hole', op: 'cut', params: { dia: 'nerve_d + fit', h: 40 }, pos: [-95, 0, 'eye_z'], rot: [0, 90, 0], detail: 64 })));
  add(makePart('sphere', P('Choroid', { name: 'Choroid', params: { dia: 'eye_d - 2*wall - 0.6' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('sphere', P('Choroid', { name: 'Choroid hollow', op: 'cut', params: { dia: 'eye_d - 2*wall - 2*shell - 0.6' }, pos: [0, 0, 'eye_z'], detail: 96 })));
  add(makePart('cylinder', P('Choroid', { name: 'Choroid front', op: 'cut', params: { dia: '2*r_open - 2', h: 40 }, pos: ['xj + 20', 0, 'eye_z'], rot: [0, 90, 0], detail: 96 })));
  add(makePart('cylinder', P('Choroid', { name: 'Choroid nerve hole', op: 'cut', params: { dia: 'nerve_d + fit', h: 40 }, pos: [-95, 0, 'eye_z'], rot: [0, 90, 0], detail: 64 })));

  add(makePart('torus', P('Ciliary body', { name: 'Ciliary body', params: { dia: 66, dia2: 8 }, pos: [76, 0, 'eye_z'], rot: [0, 90, 0], detail: 72 })));
  add(makePart('cylinder', P('Optic nerve', { name: 'Optic nerve', params: { dia: 'nerve_d', h: 117 }, pos: [-151.5, 0, 'eye_z'], rot: [0, 90, 0], detail: 64 })));

  // Retina block: six stepped layers on the base
  for (let k = 0; k < 6; k++) {
    add(makePart('box', P('Retina block', { name: 'Layer ' + (k + 1), params: { w: 90, d: 70, h: 6 }, pos: [150 - k * 4, 0, 'base_z + 3 + ' + (k * 6)] })));
  }
  add(makePart('text', P('Retina block', { name: 'Block label', text: 'RETINA', params: { size: 9, depth: 1.6 }, pos: [130, 0, 'base_z + 36'] })));

  // Top label
  add(makePart('box', P('Top label', { name: 'Label plate', params: { w: 240, d: 24, h: 5 }, pos: [0, -86, 'base_z + 2.5'] })));
  add(makePart('text', P('Top label', { name: 'Title text', text: 'HUMAN EYE MODEL', params: { size: 13, depth: 2 }, pos: [0, -86, 'base_z + 5'] })));

  // Key plate
  add(makePart('box', P('Key plate', { name: 'Key plate', params: { w: 150, d: 32, h: 5 }, pos: [-100, 82, 'base_z + 2.5'] })));
  add(makePart('text', P('Key plate', { name: 'Key line 1', text: '1 SCLERA 2 CORNEA 3 IRIS 4 LENS', op: 'cut', params: { size: 5.5, depth: 1.2 }, pos: [-100, 75, 'base_z + 3.8'] })));
  add(makePart('text', P('Key plate', { name: 'Key line 2', text: '5 RETINA 6 CHOROID 7 CILIARY 8 NERVE', op: 'cut', params: { size: 5.5, depth: 1.2 }, pos: [-100, 89, 'base_z + 3.8'] })));

  // Button plate
  add(makePart('box', P('Button plate', { name: 'Button plate', params: { w: 100, d: 32, h: 6 }, pos: [100, 82, 'base_z + 3'] })));
  add(makePart('cylinder', P('Button plate', { name: 'Button', params: { dia: 24, h: 8 }, pos: [100, 82, 'base_z + 10'], detail: 64 })));

  return parts;
}

// Pure-function tests for the Grid "Mixed" arrangement (M13).
// Extracts the REAL function sources out of photo-overlay-app.html.
//   node docs/grid-mixed-test.js [photo-overlay-app.html]
const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || 'photo-overlay-app.html', 'utf8');
function extract(name) {
  const start = html.indexOf(`\nfunction ${name}(`);
  if (start < 0) throw new Error(`could not find function ${name}`);
  let i = html.indexOf('{', start), depth = 0, end = -1;
  for (let j = i; j < html.length; j++) {
    if (html[j] === '{') depth++;
    else if (html[j] === '}') { depth--; if (depth === 0) { end = j + 1; break; } }
  }
  return html.slice(start, end);
}
const NEEDED = ['gridSpec', 'cellCount', 'mixedLayout', 'mixedBigOptions', 'activeMixed',
                'gridVariants', 'normalizeGridVariant', 'gridGeometry', 'keepBigPhotos', 'remapBigCells'];
const GRID_SPECS = { 1: [[1]], 2: [[2], [1, 1]], 3: [[3], [1, 1, 1]], 4: [[2, 2]], 5: [[2, 3]], 6: [[3, 3]],
  7: [[3, 4]], 8: [[4, 4]], 9: [[3, 3, 3]], 10: [[3, 3, 4]], 11: [[3, 4, 4]], 12: [[4, 4, 4]] };
const G = { count: 3, variant: 2, gutterPct: 0, mixed: { bigs: 1, shape: 'tall', flip: false } };
let HF = 1;
const F = new Function('G', 'GRID_SPECS', 'ratioHF',
  'const GRID_MIXED = 2, GRID_MAX_SIDE = 4;\n' + NEEDED.map(extract).join('\n') +
  '\nreturn {' + NEEDED.join(',') + '};')(G, GRID_SPECS, () => HF);

let pass = 0, fail = 0;
function ok(label, cond, detail) {
  if (cond) pass++;
  else { fail++; console.log('  FAIL', label, detail !== undefined ? '— ' + JSON.stringify(detail) : ''); }
}

// 1. Coverage matches the design doc
console.log('1. Big-image counts offered per image count');
const WANT = { 1: [], 2: [], 3: [1], 4: [2], 5: [1, 3], 6: [2], 7: [1, 5], 8: [4], 9: [3, 7],
               10: [2, 6], 11: [1, 5], 12: [4] };
for (let n = 1; n <= 12; n++) {
  const got = F.mixedBigOptions(n);
  ok(`n=${n}`, JSON.stringify(got) === JSON.stringify(WANT[n]), got);
  console.log(`   ${n}: ${got.join(', ') || '—'}`);
}

// 2. Every offered layout tiles the lattice exactly, in every shape/flip/ratio
console.log('2. Every offered layout tiles with no gaps or overlaps');
let layouts = 0;
for (let n = 3; n <= 12; n++) for (const k of F.mixedBigOptions(n))
  for (const shape of ['tall', 'wide']) for (const flip of [false, true]) for (const hf of [1, 1.25, 16 / 9]) {
    const m = F.mixedLayout(n, k, shape, flip, hf);
    const tag = `n=${n} k=${k} ${shape}${flip ? ' flip' : ''} hf=${hf.toFixed(2)}`;
    if (!m) { ok(tag + ' exists', false); continue; }
    layouts++;
    const occ = Array.from({ length: m.R }, () => Array(m.C).fill(0));
    m.cells.forEach(c => { for (let r = c.row; r < c.row + c.rs; r++) for (let q = c.col; q < c.col + c.cs; q++) {
      if (r < m.R && q < m.C) occ[r][q]++; else occ[0][0] += 99; } });
    ok(tag + ' covers every spot once', occ.every(row => row.every(v => v === 1)), occ);
    ok(tag + ' has n cells', m.cells.length === n, m.cells.length);
    const bigs = m.cells.filter(c => c.big);
    ok(tag + ' has k bigs of the right shape', bigs.length === k &&
      bigs.every(c => shape === 'tall' ? (c.rs === 2 && c.cs === 1) : (c.cs === 2 && c.rs === 1)), bigs);
    ok(tag + ' sides ≤ 4', m.C <= 4 && m.R <= 4, [m.C, m.R]);
    ok(tag + ' reading order', m.cells.every((c, i) => !i ||
      (m.cells[i - 1].row < c.row || (m.cells[i - 1].row === c.row && m.cells[i - 1].col < c.col))));
  }
console.log(`   ${layouts} layouts checked`);

// 3. The 3-image case is exactly what the owner described
console.log('3. Three images: one tall beside two stacked');
{
  const m = F.mixedLayout(3, 1, 'tall', false, 1);
  ok('2×2 lattice', m.C === 2 && m.R === 2, m);
  ok('cell 1 is the tall one on the left', m.cells[0].big && m.cells[0].col === 0 && m.cells[0].rs === 2, m.cells[0]);
  const f = F.mixedLayout(3, 1, 'tall', true, 1);
  ok('flip puts it on the right', f.cells.find(c => c.big).col === 1, f.cells);
  const w = F.mixedLayout(3, 1, 'wide', false, 1);
  ok('wide puts it across the top', w.cells[0].big && w.cells[0].row === 0 && w.cells[0].cs === 2, w.cells);
}

// 4. Pixel geometry: rects meet the gutters and stay inside the canvas
console.log('4. gridGeometry with gutters');
{
  Object.assign(G, { count: 5, variant: 2, gutterPct: 2, mixed: { bigs: 1, shape: 'tall', flip: false } });
  HF = 1.25;
  const W = 1000, { rects, H, g } = F.gridGeometry(W);
  ok('5 rects', rects.length === 5, rects.length);
  ok('all inside the canvas with an outer gutter', rects.every(r =>
    r.x >= g - 1e-6 && r.y >= g - 1e-6 && r.x + r.w <= W - g + 1e-6 && r.y + r.h <= H - g + 1e-6), rects);
  const big = rects.find(r => r.big), small = rects.filter(r => !r.big);
  ok('big spans two small heights plus one gutter', Math.abs(big.h - (2 * small[0].h + g)) < 1e-6, [big.h, small[0].h, g]);
  ok('cellCount follows the mixed layout', F.cellCount() === 5);
}

// 5. Non-mixed grids are untouched, and stale settings normalize
console.log('5. Existing layouts and normalization');
{
  Object.assign(G, { count: 5, variant: 0, gutterPct: 0 });
  const { rects } = F.gridGeometry(1000);
  ok('standard 5-up is still 2 over 3', rects.filter(r => r.y === 0).length === 2 && rects.length === 5);
  ok('no big flags on standard grids', rects.every(r => !r.big));
  ok('3 offers Horizontal, Vertical, Mixed',
    JSON.stringify(F.gridVariants(3).map(o => o.label)) === '["Horizontal","Vertical","Mixed"]');
  ok('2 offers no Mixed', !F.gridVariants(2).some(o => o.v === 2));
  ok('4 offers Standard, Mixed', JSON.stringify(F.gridVariants(4).map(o => o.label)) === '["Standard","Mixed"]');
  Object.assign(G, { count: 2, variant: 2 }); F.normalizeGridVariant();
  ok('Mixed on 2 falls back to variant 0', G.variant === 0);
  Object.assign(G, { count: 6, variant: 2, mixed: { bigs: 3, shape: 'tall', flip: false } }); F.normalizeGridVariant();
  ok('untileable bigs fall back to the first option', G.variant === 2 && G.mixed.bigs === 2, G.mixed);
  Object.assign(G, { count: 6, variant: 1 }); F.normalizeGridVariant();
  ok('Vertical on 6 (no such variant) falls back', G.variant === 0);
}

// 6. Flip / shape keep the same photo big
console.log('6. Flip and shape keep the big photo big');
{
  Object.assign(G, { count: 7, variant: 2, gutterPct: 0, mixed: { bigs: 1, shape: 'wide', flip: false } });
  HF = 1;
  G.cells = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map(id => ({ id }));
  G.selCell = 0;
  const bigId = () => G.cells[F.gridGeometry(1000).rects.findIndex(r => r.big)].id;
  const was = bigId();
  F.keepBigPhotos(() => { G.mixed.flip = true; });
  ok('flip keeps the big photo', bigId() === was, [was, bigId()]);
  ok('selection follows its photo', G.cells[G.selCell].id === 'A', G.selCell);
  F.keepBigPhotos(() => { G.mixed.shape = 'tall'; });
  ok('shape change keeps the big photo', bigId() === was, [was, bigId()]);
  ok('no photo lost or duplicated', G.cells.map(c => c.id).sort().join('') === 'ABCDEFG', G.cells.map(c => c.id));
  const smallsBefore = G.cells.filter((c, i) => !F.gridGeometry(1000).rects[i].big).map(c => c.id).join('');
  F.keepBigPhotos(() => { G.mixed.flip = false; });
  const smallsAfter = G.cells.filter((c, i) => !F.gridGeometry(1000).rects[i].big).map(c => c.id).join('');
  ok('small photos keep their order', smallsBefore === smallsAfter, [smallsBefore, smallsAfter]);
  G.cells = []; G.selCell = null;
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

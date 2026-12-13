// Pure-function tests for the M12 review fixes.
// Extracts the REAL function sources out of photo-overlay-app.html — no
// browser, no localStorage, no session state.
//   node docs/review-fixes-test.js [photo-overlay-app.html]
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

let pass = 0, fail = 0;
function ok(label, cond, detail) {
  if (cond) { pass++; console.log('  ok  ', label); }
  else { fail++; console.log('  FAIL', label, detail !== undefined ? '— ' + JSON.stringify(detail) : ''); }
}
const near = (a, b, eps) => Math.abs(a - b) <= eps;

(async () => {
  // ── 1. preloadIcons — every caller's callback fires, not just the first
  console.log('\n1. preloadIcons — later crops still render');
  {
    const pending = [];
    class Image { set src(v) { pending.push(this); } }
    const preloadIcons = new Function('ICON_URIS', 'ICON_KEYS', 'ICONS', 'Image',
      'let ICONS_READY = null;\n' + extract('preloadIcons') + '\nreturn preloadIcons;')(
      { a: 1, b: 2 }, ['a', 'b'], {}, Image);
    const fired = [0, 0, 0];
    preloadIcons(() => fired[0]++);
    pending.forEach((img, k) => (k ? img.onerror() : img.onload()));   // one load fails
    await new Promise(r => setTimeout(r, 0));
    preloadIcons(() => fired[1]++);
    preloadIcons(() => fired[2]++);
    await new Promise(r => setTimeout(r, 0));
    ok('first call fires', fired[0] === 1, fired);
    ok('second and third calls fire too', fired[1] === 1 && fired[2] === 1, fired);
    ok('icons are fetched only once', pending.length === 2, pending.length);
  }

  // ── 2. refreshLayoutFrame — the size cap never changes what you framed
  console.log('\n2. Layout size cap keeps the framed region');
  {
    const NEEDED = ['getOutputDims', 'clampOffsetFor', 'resetCropState', 'selectedRatio',
                    'borderReserve', 'photoAspect', 'refreshLayoutFrame'];
    const L = {};
    const CAP = 8000;
    const f = new Function('L', 'BORDER_MAX_RESERVE', 'CANVAS_MAX_PX',
      NEEDED.map(extract).join('\n') + '\nreturn {' + NEEDED.join(',') + '};')(L, 0.8, CAP);
    const none = { top: 0, right: 0, bottom: 0, left: 0, outside: {}, color: '#fff' };
    const cases = [
      ['24MP 4:5, no border (under the cap)', 4000, 6000, '4:5', none],
      ['61MP 4:5, 10% OUT left+right', 6336, 9504, '4:5',
        { top: 0, right: 10, bottom: 0, left: 10, outside: { left: true, right: true }, color: '#fff' }],
      ['45MP landscape, original', 8256, 5504, 'original', none],
      ['102MP 4:5, no border', 8736, 11648, '4:5', none],
      ['102MP 4:5, 30% OUT chin', 8736, 11648, '4:5',
        { top: 0, right: 0, bottom: 30, left: 0, outside: { bottom: true }, color: '#fff' }],
    ];
    cases.forEach(([label, w, h, ratio, border]) => {
      Object.assign(L, { imageBitmap: { width: w, height: h }, cropRatio: ratio, border,
        crop: { scale: 1, offsetX: 0, offsetY: 0, outW: 0, outH: 0 }, frame: null });
      // What the crop stage does: centre a scale-1 crop at the derived aspect
      f.resetCropState({ bitmap: L.imageBitmap, aspect: f.photoAspect(), crop: L.crop });
      const chosen = { w: L.crop.outW / L.crop.scale, h: L.crop.outH / L.crop.scale,
                       x: L.crop.offsetX / L.crop.scale, y: L.crop.offsetY / L.crop.scale };
      const fr = f.refreshLayoutFrame();
      const drawn = { w: L.crop.outW / L.crop.scale, h: L.crop.outH / L.crop.scale,
                      x: L.crop.offsetX / L.crop.scale, y: L.crop.offsetY / L.crop.scale };
      ok(`${label}: canvas within ${CAP}px`, Math.max(fr.canvasW, fr.canvasH) <= CAP,
        [fr.canvasW, fr.canvasH]);
      ok(`${label}: same source region drawn`,
        near(drawn.w, chosen.w, 2) && near(drawn.h, chosen.h, 2) &&
        near(drawn.x, chosen.x, 2) && near(drawn.y, chosen.y, 2), { chosen, drawn });
      ok(`${label}: photo box keeps the crop's shape`,
        near(fr.photoW / fr.photoH, L.crop.outW / L.crop.outH, 0.002),
        [fr.photoW, fr.photoH, L.crop.outW, L.crop.outH]);
    });
  }

  // ── 3. EXIF formatting
  console.log('\n3. Shutter and aperture formatting');
  {
    const formatShutter = new Function(extract('formatShutter') + '\nreturn formatShutter;')();
    const formatAperture = new Function(extract('formatAperture') + '\nreturn formatAperture;')();
    const S = [[0.005, '1/200s'], [1 / 8000, '1/8000s'], [0.25, '1/4s'], [0.3, '0.3s'],
               [0.8, '0.8s'], [1, '1s'], [1.3, '1.3s'], [30, '30s'], [0, '—'], [undefined, '—']];
    S.forEach(([v, want]) => ok(`shutter ${v} → ${want}`, formatShutter(v) === want, formatShutter(v)));
    ok('aperture uses FNumber', formatAperture(1.8, 99) === 'f 1.8', formatAperture(1.8, 99));
    ok('aperture converts APEX 6 → f 8.0', formatAperture(undefined, 6) === 'f 8.0', formatAperture(undefined, 6));
    ok('aperture missing → —', formatAperture() === '—');
  }

  // ── 4. Shortcuts stay quiet while typing
  console.log('\n4. isTypingTarget');
  {
    const isTypingTarget = new Function(extract('isTypingTarget') + '\nreturn isTypingTarget;')();
    ok('textarea is typing', isTypingTarget({ tagName: 'TEXTAREA' }));
    ok('input is typing', isTypingTarget({ tagName: 'INPUT' }));
    ok('contenteditable is typing', isTypingTarget({ tagName: 'DIV', isContentEditable: true }));
    ok('canvas is not', !isTypingTarget({ tagName: 'CANVAS' }));
    ok('window/null is not', !isTypingTarget(null));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();

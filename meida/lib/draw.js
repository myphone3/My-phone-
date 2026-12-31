// ציור עם תנועה עדינה למוצר בלי תמונה, לפי השם שלו
const K = '#334155', B = '#0e7490', L = '#bfe8f2', W = '#ffffff', O = '#f59e0b', G = '#22c55e', R = '#ef4444', V = '#7c3aed', S = '#e2e8f0';
const r = (x, y, w, h, rx, f, s = K, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" stroke="${s}" stroke-width="2" ${more}/>`;
const p = (d, s = K, f = 'none', more = '') => `<path d="${d}" stroke="${s}" fill="${f}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const c = (x, y, q, f, s = K, more = '') => `<circle cx="${x}" cy="${y}" r="${q}" fill="${f}" stroke="${s}" stroke-width="2" ${more}/>`;
const g = (cls, ...a) => `<g class="dr-${cls}">${a.join('')}</g>`;
const bolt = (x, y) => g('blink', p(`M${x + 3} ${y}l-5 7h4l-1 6 6-8h-4z`, O, O));
const keys = (x, y, dx, dy, q, f) => [0, 1, 2, 3].flatMap((j) => [0, 1, 2].map((i) => `<rect class="dr-key" style="animation-delay:${((i + j * 3) * 0.12).toFixed(2)}s" x="${x + i * dx}" y="${y + j * dy}" width="${q}" height="${q * 0.7}" rx="1" fill="${f}"/>`)).join('');

export const DRAW = {
  glass: r(9, 6, 21, 36, 4, K) + r(12, 11, 15, 25, 1, '#64748b', '#64748b') + g('glass', r(17, 5, 21, 36, 4, L, B, 'fill-opacity=".72"') + p('M22 18l8-8M22 25l11-11', W)),
  book: r(22, 6, 20, 36, 4, W) + r(25, 11, 14, 25, 1, L, L) + g('flip', r(4, 6, 18, 36, 3, V) + p('M9 12v24', W)) ,
  sili: g('hug', r(10, 4, 28, 40, 8, G, '#15803d') + r(14, 8, 20, 32, 5, W, '#15803d')) + r(16, 10, 16, 28, 3, S) + c(21, 15, 2, K) + c(27, 15, 2, K),
  wall: r(12, 16, 24, 26, 5, W) + p('M19 16V6M29 16V6') + bolt(23, 23),
  car: r(15, 5, 18, 14, 4, W) + p('M19 10h10') + p('M18 19h12l-2 20h-8z', K, S) + r(21, 39, 6, 5, 2, R) + bolt(23, 23),
  cable: p('M12 14c0 24 24-4 24 20', B, 'none', 'class="dr-flow"') + r(7, 5, 10, 10, 2, S) + p('M10 5V2h4v3') + r(31, 33, 10, 10, 2, S) + p('M34 43v3h4v-3'),
  batt: r(11, 9, 26, 34, 4, W) + r(18, 4, 12, 5, 1, K) + g('fill', r(14, 12, 20, 28, 2, G, G)) + p('M24 19v12M18 25h12', W),
  screen: r(11, 4, 26, 34, 4, K) + g('on', r(14, 8, 20, 26, 1, L, L) + p('M18 26l5-6 4 4 4-6', B)) + p('M20 38v3h8v3', O),
  ear: p('M9 29v-5a15 15 0 0 1 30 0v5') + g('beat', r(5, 26, 9, 15, 4, B) + r(34, 26, 9, 15, 4, B)) + g('blink', p('M19 28v6M24 25v12M29 28v6', O)),
  buds: g('beat', c(15, 16, 6, W) + p('M15 22v14') + c(33, 16, 6, W) + p('M33 22v14')) + g('blink', p('M22 10q2-3 4 0M20 6q4-5 8 0', O)),
  spk: r(11, 4, 26, 40, 5, K) + c(24, 13, 4, S) + g('beat', c(24, 30, 9, B, W) + c(24, 30, 3, W, W)),
  card: g('drop', p('M13 5h16l8 8v30H13z', K, B) + p('M18 10v6M23 10v6M28 11v5', O) + p('M18 28h14M18 34h9', W)),
  read: g('drop', p('M17 3h10l5 5v14H17z', K, B) + p('M21 7v4M25 7v4', O)) + r(9, 20, 30, 15, 4, W) + r(18, 35, 12, 9, 1, S) + g('blink', c(33, 28, 1.5, G, G)),
  usb: g('drop', r(13, 18, 22, 26, 5, V) + r(17, 5, 14, 13, 1, S) + p('M21 10v2M27 10v2')) + c(24, 36, 2, W, W),
  hdd: r(7, 5, 34, 38, 4, S) + c(24, 21, 12, W) + g('spin', p('M24 12a9 9 0 0 1 9 9', B) + p('M24 30a9 9 0 0 1-9-9', B)) + c(24, 21, 2, K) + p('M36 38l-9-12', O),
  mp3: r(9, 5, 24, 38, 5, W) + r(13, 9, 16, 11, 1, L, B) + c(21, 31, 7, S) + c(21, 31, 2, K) + g('note', p('M37 20v-9l5-1v8', O) + c(35.500, 20, 1.700, O, O) + c(40.500, 18, 1.700, O, O)),
  phone: r(12, 3, 24, 42, 5, K) + r(16, 8, 16, 13, 1, L, L) + keys(16, 25, 6, 4.500, 4, W),
  touch: r(12, 3, 24, 42, 5, K) + g('on', r(15, 8, 18, 30, 1, L, L)) + g('beat', c(24, 23, 4, W, B)),
  keys: r(8, 4, 32, 40, 5, S) + keys(13, 9, 8.500, 8.500, 6, B),
  cam: p('M7 14h9l3-5h10l3 5h9v26H7z', K, W) + c(24, 26, 9, L) + g('beat', c(24, 26, 4, B)) + g('blink', p('M37 9l3-4M41 11l4-1', O)),
  hold: g('tilt', r(13, 4, 22, 30, 4, K) + r(16, 8, 16, 22, 1, L, L)) + p('M10 28v7h28v-7') + p('M24 35v6M15 44h18'),
  watch: p('M17 13l2-9h10l2 9M17 35l2 9h10l2-9', K, S) + c(24, 24, 13, W) + p('M24 24v-7') + g('spin', p('M24 24l6 3', O)),
  tool: p('M6 42l14-14', S, 'none', 'style="stroke-width:5"') + p('M18 30l7-7', O) + p('M23 21l4 4L43 9l-4-4z', K, B) + g('note', p('M8 32q-3-4 0-7t0-7', '#94a3b8')),
  spray: r(15, 17, 20, 27, 4, B) + r(20, 10, 10, 7, 1, S) + p('M19 27h12M19 33h8', W) + g('blink', p('M16 12H8M16 9L9 5M16 15l-7 4', K)),
  port: r(8, 28, 32, 14, 5, S) + r(15, 32, 18, 6, 3, K) + g('plug', r(18, 14, 12, 10, 1, W) + r(14, 3, 20, 12, 3, B)),
  part: g('spin', p('M24 6v6M24 36v6M6 24h6M36 24h6M11 11l4.500 4.500M32.500 32.500L37 37M37 11l-4.500 4.500M15.500 32.500L11 37', K, 'none', 'style="stroke-width:5"') + c(24, 24, 11, B)) + c(24, 24, 4, W),
  box: p('M6 17l18-8 18 8v20l-18 8-18-8z', K, '#fde7bf') + p('M6 17l18 8 18-8M24 25v20') + g('lid', p('M15 13l18 8v6', O)),
};

// הסדר חשוב: "מגן מסך" לפני "מסך", "סוללה לנגן" היא סוללה
const RULES = [
  ['glass', /(מגנ|מגני|זכוכית|מדבק)\S*\s.*מסכ|מגנ מסכ|זכוכית/], ['book', /ספר(?!י)|ארנק|נפתח/], ['sili', /(מגנ|כיסוי|סיליקונ|קייס|נרתיק|באמפר)/],
  ['card', /(כרטיס|כרטיסי) (זיכרונ|זכרונ|מיקרו)|microsd|\bsd\b/], ['read', /קורא|מפצל|מתאמ/], ['usb', /דיסק ?אונ ?קי|\busb stick/], ['hold', /מעמד|מחזיק|תושבת/],
  ['wall', /^מטענ (?!נייד)(?!.*רכב)/], ['cable', /כבל|\baux\b/], ['car', /(מטענ|שקע).*רכב/], ['port', /שקע|קונקטור/], ['wall', /מטענ (?!נייד)|מטענ$|שנאי|ראש מטענ/], ['batt', /סוללה|סוללת|מטענ נייד|פאוור/],
  ['screen', /^מסכ|מסכ\b|\blcd\b/], ['keys', /מקשימ (?!.*פלאפונ)|פלאט|מקלדת/], ['hdd', /הארד|כוננ|דיסק/], ['buds', /airpods|אוזניות.*(tws|כפתור|אלחוט)/], ['ear', /אוזני/], ['spk', /רמקול|בידורית/],
  ['mp3', /נגנ|\bmp3\b/], ['cam', /מצלמ/], ['watch', /שעונ/], ['spray', /ספריי|תרסיס|דבק/], ['tool', /מלחמ|מברג|פינצט|כלי|מיילר/],
  ['touch', /טאבלט|אייפונ|iphone|galaxy|גלקסי|סמארטפונ/], ['phone', /פלאפונ|טלפונ|מכשיר|נוקיה|nokia|qin|zte|qlyx|\b[qdfk]\d{1,2}\b/],
];
const PART = { screen: 'screen', battery: 'batt', port: 'port', tool: 'tool', part: 'part' };
const FINAL = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
const plain = (s) => String(s || '').toLowerCase().replace(/[ךםןףץ]/g, (x) => FINAL[x]).replace(/["'`׳״]/g, '').replace(/[-_/.,:;()[\]–—]+/g, ' ').replace(/\s+/g, ' ').trim();
export function drawKind(name, part) {
  const n = plain(name);
  return (RULES.find(([, re]) => re.test(n)) || [])[0] || PART[part] || 'box';
}

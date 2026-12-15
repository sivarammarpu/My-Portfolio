// Port of assistive_nav/{tracking,priorities,utils}.py. tests/parity.test.mjs checks both give the same numbers.
export const CLASS_RISK = { person: 1, bicycle: .85, motorcycle: .9, car: .95, bus: .95, truck: .95, dog: .8, cat: .65, chair: .7, bench: .7, 'dining table': .65, couch: .6, bed: .6, 'potted plant': .6, suitcase: .7, 'fire hydrant': .75, 'stop sign': .6, train: .95, cow: .85 };
export const COCO = 'person,bicycle,car,motorcycle,airplane,bus,train,truck,boat,traffic light,fire hydrant,stop sign,parking meter,bench,bird,cat,dog,horse,sheep,cow,elephant,bear,zebra,giraffe,backpack,umbrella,handbag,tie,suitcase,frisbee,skis,snowboard,sports ball,kite,baseball bat,baseball glove,skateboard,surfboard,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,chair,couch,potted plant,bed,dining table,toilet,tv,laptop,mouse,remote,keyboard,cell phone,microwave,oven,toaster,sink,refrigerator,book,clock,vase,scissors,teddy bear,hair drier,toothbrush'.split(',');
export const IGNORED = new Set('tie,frisbee,sports ball,baseball bat,baseball glove,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,mouse,remote,keyboard,cell phone,book,clock,scissors,hair drier,toothbrush,kite,bird,airplane'.split(','));
export const WEIGHTS = { near: .34, approach: .16, center: .14, persistence: .14, recent: .12, confidence: .05, risk: .05 };
export const MAX_DEPTH = 8;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
export const sector = cx => cx < .33 ? 'left' : cx > .67 ? 'right' : 'center';
export const centerPriority = cx => 1 - Math.min(Math.abs(cx - .5) / .5, 1);

export function iou(a, b) {
  const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), i = w * h;
  if (!i) return 0;
  return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i);
}

export class Tracker {
  constructor(threshold = .35, maxAge = 1.2) { this.threshold = threshold; this.maxAge = maxAge; this.next = 1; this.tracks = new Map(); }
  update(dets, t) {
    const used = new Set();
    for (const d of dets) {
      let best = -1, score = 0;
      for (const [id, s] of this.tracks) {
        if (s.label !== d.label || used.has(id)) continue;
        const v = iou(d.box, s.box);
        if (v >= this.threshold && v > score) { score = v; best = id; }
      }
      if (best < 0) best = this.next++;
      this.tracks.set(best, { label: d.label, box: d.box, seen: t });
      used.add(best); d.id = best;
    }
    for (const [id, s] of this.tracks) if (t - s.seen > this.maxAge) this.tracks.delete(id);
    return dets;
  }
}

// records: {label, conf, depth, cx, t, id}. Long window 3 s, short window 1 s.
export function priorities(records, now, { long = 3, short = 1, maxDepth = MAX_DEPTH } = {}) {
  const groups = new Map();
  for (const r of records) {
    if (r.t < now - long) continue;
    const key = r.id >= 0 ? `${r.label}:track_${r.id}` : `${r.label}:${sector(r.cx)}`;
    if (!groups.has(key)) groups.set(key, { key, id: r.id, label: r.label, all: [], recent: [] });
    const g = groups.get(key); g.all.push(r); if (r.t >= now - short) g.recent.push(r);
  }
  const out = [];
  for (const g of groups.values()) {
    if (!g.recent.length) continue;
    const longD = mean(g.all.map(r => r.depth)), shortD = mean(g.recent.map(r => r.depth));
    const part = {
      near: clamp(1 - shortD / Math.max(maxDepth, .1), 0, 1),
      center: mean(g.all.map(r => centerPriority(r.cx))),
      persistence: clamp(g.all.length / 6, 0, 1),
      recent: clamp(g.recent.length / 4, 0, 1),
      approach: shortD < longD ? clamp((longD - shortD) / Math.max(longD, .1), 0, 1) : 0,
      confidence: clamp(mean(g.all.map(r => r.conf)), 0, 1),
      risk: CLASS_RISK[g.label] ?? .55,
    };
    const last = g.recent[g.recent.length - 1];
    out.push({ key: g.key, id: g.id, label: g.label, sector: sector(last.cx), cx: last.cx, distance: shortD, approach: part.approach, part,
      score: 100 * Object.entries(WEIGHTS).reduce((s, [k, w]) => s + w * part[k], 0) });
  }
  return out.sort((a, b) => b.score - a.score);
}

const LANG = {
  en: { code: 'en-IN', warn: 'Warning', close: 'very close', about: n => `about ${n} ${n === 1 ? 'meter' : 'meters'}`, where: { center: 'ahead', left: 'on your left', right: 'on your right' }, line: (o, d, w) => `${o} ${d} ${w}`, sep: '; ', names: {} },
  te: { code: 'te-IN', warn: 'జాగ్రత్త', close: 'చాలా దగ్గర', about: n => `సుమారు ${n} ${n === 1 ? 'మీటరు' : 'మీటర్లు'}`, where: { center: 'ఎదురుగా', left: 'ఎడమ వైపు', right: 'కుడి వైపు' }, line: (o, d, w) => `${w} ${o}, ${d}`, sep: '. ',
    names: { person: 'మనిషి', bicycle: 'సైకిల్', car: 'కారు', motorcycle: 'బైక్', bus: 'బస్సు', train: 'రైలు', truck: 'లారీ', 'traffic light': 'ట్రాఫిక్ లైట్', bench: 'బెంచీ', cat: 'పిల్లి', dog: 'కుక్క', cow: 'ఆవు', horse: 'గుర్రం', backpack: 'బ్యాగు', handbag: 'బ్యాగు', suitcase: 'సూట్‌కేసు', chair: 'కుర్చీ', couch: 'సోఫా', 'potted plant': 'పూల కుండీ', bed: 'మంచం', 'dining table': 'బల్ల', tv: 'టీవీ', laptop: 'ల్యాప్‌టాప్', refrigerator: 'ఫ్రిజ్', umbrella: 'గొడుగు' } },
  hi: { code: 'hi-IN', warn: 'सावधान', close: 'बहुत पास', about: n => `लगभग ${n} मीटर`, where: { center: 'सामने', left: 'बाईं ओर', right: 'दाईं ओर' }, line: (o, d, w) => `${w} ${o}, ${d}`, sep: '. ',
    names: { person: 'व्यक्ति', bicycle: 'साइकिल', car: 'कार', motorcycle: 'बाइक', bus: 'बस', train: 'ट्रेन', truck: 'ट्रक', 'traffic light': 'ट्रैफिक लाइट', bench: 'बेंच', cat: 'बिल्ली', dog: 'कुत्ता', cow: 'गाय', horse: 'घोड़ा', backpack: 'बैग', handbag: 'बैग', suitcase: 'सूटकेस', chair: 'कुर्सी', couch: 'सोफ़ा', 'potted plant': 'गमला', bed: 'पलंग', 'dining table': 'मेज़', tv: 'टीवी', laptop: 'लैपटॉप', refrigerator: 'फ्रिज', umbrella: 'छाता' } },
};
export const speechCode = l => LANG[l].code;
export const distanceText = (m, l = 'en') => m < .8 ? LANG[l].close : LANG[l].about(Math.max(1, roundEven(m)));
// Python rounds halves to the even number; match it.
const roundEven = v => { const f = Math.floor(v), d = v - f; return d > .5 || (d === .5 && f % 2) ? f + 1 : f; };
export const sentence = (p, l = 'en') => { const L = LANG[l]; return L.line(L.names[p.label] ?? p.label, distanceText(p.distance, l), L.where[p.sector]); };
export function message(items, { top = 3, min = 30, lang = 'en' } = {}) {
  const pick = items.filter(p => p.score >= min).slice(0, top);
  return pick.length ? `${LANG[lang].warn}: ${pick.map(p => sentence(p, lang)).join(LANG[lang].sep)}.` : '';
}

// YOLO11 output [1, 84, N] -> boxes in 0..1 image coordinates.
export function decode(data, dims, w, h, conf = .35, overlap = .5) {
  const [, rows, n] = dims, boxes = [];
  for (let i = 0; i < n; i++) {
    let c = -1, s = conf;
    for (let k = 4; k < rows; k++) { const v = data[k * n + i]; if (v > s) { s = v; c = k - 4; } }
    if (c < 0 || IGNORED.has(COCO[c])) continue;
    const x = data[i] / w, y = data[n + i] / h, bw = data[2 * n + i] / w / 2, bh = data[3 * n + i] / h / 2;
    boxes.push({ label: COCO[c], conf: s, box: [clamp(x - bw, 0, 1), clamp(y - bh, 0, 1), clamp(x + bw, 0, 1), clamp(y + bh, 0, 1)] });
  }
  boxes.sort((a, b) => b.conf - a.conf);
  const keep = [];
  for (const b of boxes) if (!keep.some(k => k.label === b.label && iou(k.box, b.box) > overlap)) keep.push(b);
  return keep;
}

// Median depth of the middle half of a box, as in estimate_object_depth().
export function boxDepth(map, w, h, [x1, y1, x2, y2]) {
  const bw = x2 - x1, bh = y2 - y1, v = [];
  const a = Math.floor((x1 + bw / 4) * w), b = Math.max(a + 1, Math.ceil((x2 - bw / 4) * w)), c = Math.floor((y1 + bh / 4) * h), d = Math.max(c + 1, Math.ceil((y2 - bh / 4) * h));
  for (let y = c; y < Math.min(d, h); y++) for (let x = a; x < Math.min(b, w); x++) v.push(map[y * w + x]);
  v.sort((p, q) => p - q);
  return v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
}

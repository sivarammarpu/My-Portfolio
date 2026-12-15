import { Tracker, priorities, message, speechCode, sector, WEIGHTS } from './core.js';
const $ = id => document.getElementById(id), video = $('video'), still = $('still'), over = $('over'), ctx = over.getContext('2d');
const LONG = 3, SPEAK_EVERY = 3000;
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
let worker, ready, mode = 'idle', busy = false, job = 0, stream, facing = 'environment', mirror = false, tracker = new Tracker(), records = [], items = [], dets = [], map = null, lastSpoke = 0, lastText = '', lastTextAt = 0, wake, fileUrl;
let scale = Math.min(3, Math.max(.3, +store.get('nav-scale', 1) || 1));
const status = t => { $('status').textContent = t; };

// ---------- drawing
const place = d => Math.log2(1 + Math.min(d, 9)) / Math.log2(10);
document.querySelectorAll('.tiles>i').forEach(e => e.style.setProperty('--p', place(+e.style.getPropertyValue('--y'))));
function size() { return mode === 'live' || mode === 'video' ? [video.videoWidth, video.videoHeight] : [still.naturalWidth, still.naturalHeight]; }
function draw() {
  const [w, h] = size(); if (!w) return;
  const box = $('view').getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), k = Math.min(box.width / w, box.height / h), W = w * k, H = h * k, ox = (box.width - W) / 2, oy = (box.height - H) / 2;
  over.width = box.width * dpr; over.height = box.height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if ($('deep').checked && map) { ctx.globalAlpha = .82; ctx.drawImage(heat(map), ox, oy, W, H); ctx.globalAlpha = 1; }
  const rank = new Map(items.map((p, i) => [p.id, i]));
  ctx.font = '700 16px Atkinson,Verdana'; ctx.textBaseline = 'middle';
  for (const d of [...dets].sort((a, b) => (rank.get(b.id) ?? 99) - (rank.get(a.id) ?? 99))) {
    const top = (rank.get(d.id) ?? 99) < 3, hot = d.depth < 1.2, [a, b, c, e] = d.box, x = ox + a * W, y = oy + b * H, bw = (c - a) * W, bh = (e - b) * H;
    ctx.lineWidth = top ? 5 : 2; ctx.strokeStyle = '#111'; ctx.strokeRect(x, y, bw, bh); ctx.lineWidth = top ? 3 : 1.5; ctx.strokeStyle = hot ? '#ff4a3a' : top ? '#ffc61a' : '#fff'; ctx.strokeRect(x, y, bw, bh);
    if (!top) continue;
    const t = `${rank.get(d.id) + 1}  ${d.label}`, tw = ctx.measureText(t).width + 16, tx = Math.min(Math.max(x, ox), ox + W - tw), ty = Math.max(y - 27, oy);
    ctx.fillStyle = hot ? '#c4160a' : '#ffc61a'; ctx.fillRect(tx, ty, tw, 27); ctx.fillStyle = hot ? '#fff' : '#111'; ctx.fillText(t, tx + 8, ty + 14);
  }
}
function heat(m) {
  const c = new OffscreenCanvas(m.w, m.h), x = c.getContext('2d'), im = x.createImageData(m.w, m.h);
  for (let i = 0; i < m.data.length; i++) { const v = Math.max(0, 1 - m.data[i] * scale / 8), j = i * 4; im.data[j] = 20 + 235 * v; im.data[j + 1] = 20 + 178 * v * v; im.data[j + 2] = 30 * (1 - v); im.data[j + 3] = 255; }
  x.putImageData(im, 0, 0); return c;
}
const dots = new Map();
function walkway() {
  const shown = items.slice(0, 5), live = new Set();
  shown.forEach((p, i) => {
    let e = dots.get(p.key); if (!e) { e = document.createElement('div'); $('dots').append(e); dots.set(p.key, e); }
    live.add(p.key); e.className = 'dot' + (p.distance < 1.2 ? ' hot' : i > 2 ? ' low' : ''); e.textContent = i + 1; e.style.zIndex = 9 - i;
    e.style.left = Math.min(95, Math.max(5, p.cx * 100)) + '%'; e.style.bottom = 14 + 80 * place(p.distance) + '%';
  });
  for (const [k, e] of dots) if (!live.has(k)) { e.remove(); dots.delete(k); }
  $('order').replaceChildren(...shown.slice(0, 3).map((p, i) => { const li = document.createElement('li'), n = document.createElement('b'), d = document.createElement('span'); n.textContent = `${i + 1}  ${p.label}`; d.textContent = `${p.distance.toFixed(1)} m`; if (p.distance < 1.2) li.className = 'hot'; li.append(n, d); return li; }));
}

// ---------- speech, beeps, vibration
let voices = []; const readVoices = () => { voices = window.speechSynthesis?.getVoices() ?? []; }; readVoices(); window.speechSynthesis?.addEventListener?.('voiceschanged', readVoices);
const hasVoice = l => l === 'en' || voices.some(v => v.lang.toLowerCase().replace('_', '-').startsWith(l));
function speak(text, lang, urgent) {
  if (!window.speechSynthesis || !$('voice').checked || !text) return;
  if (speechSynthesis.speaking || speechSynthesis.pending) { if (!urgent) return; speechSynthesis.cancel(); }
  const u = new SpeechSynthesisUtterance(text); u.lang = speechCode(lang); u.rate = 1.05; const v = voices.find(v => v.lang.toLowerCase().replace('_', '-').startsWith(lang)); if (v) u.voice = v; speechSynthesis.speak(u);
}
function announce(force) {
  const now = performance.now(), lang = $('lang').value, text = message(items, { lang }), first = items[0], hot = !!first && first.distance < 1.2 && first.sector === 'center';
  $('line').textContent = text || (mode === 'idle' ? '' : 'Nothing close detected'); $('line').lang = text ? lang : 'en'; document.querySelector('.say').classList.toggle('hot', hot);
  const sayLang = hasVoice(lang) ? lang : 'en', due = force || now - lastSpoke > (hot ? 1500 : SPEAK_EVERY), repeat = !force && text === lastText && now - lastTextAt < (hot ? 4000 : 9000);
  if (!text || !due || repeat) return;
  lastSpoke = now; lastText = text; lastTextAt = now; speak(message(items, { lang: sayLang }), sayLang, hot || force);
  if (hot) navigator.vibrate?.([120, 60, 120]);
}
let audio; (function beeper() {
  const p = items[0], on = $('beep').checked && (mode === 'live' || mode === 'video') && p && p.distance < 4;
  if (on) { audio ??= new AudioContext(); const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain(), s = audio.createStereoPanner(); o.frequency.value = 880 - 110 * p.distance; s.pan.value = Math.max(-1, Math.min(1, (p.cx - .5) * 2.4)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + .09); o.connect(g).connect(s).connect(audio.destination); o.start(t); o.stop(t + .1); }
  setTimeout(beeper, on ? Math.max(130, p.distance * 260) : 250);
})();

// ---------- models
function boot() {
  return ready ??= new Promise((ok, no) => {
    $('go').disabled = $('sample').disabled = $('pick').disabled = true; status('Getting the vision models. This happens once.');
    worker = new Worker('worker.js', { type: 'module' });
    worker.onerror = e => { ready = null; no(new Error(e.message || 'The vision worker could not start')); };
    worker.onmessage = ({ data: d }) => {
      if (d.type === 'progress') { $('bar').style.width = 100 * d.got / d.total + '%'; $('gotext').textContent = `Loading ${Math.round(d.got / 1e6)} of ${Math.round(d.total / 1e6)} MB`; }
      else if (d.type === 'starting') $('gotext').textContent = 'Warming up';
      else if (d.type === 'ready') ok(d.gpu);
      else if (d.type === 'result') result(d);
      else if (d.type === 'error') { busy = false; if (d.stage === 'init') { ready = null; worker.terminate(); no(new Error(d.text)); } else if (d.job === job) status('This frame could not be read: ' + d.text); }
    };
    worker.postMessage({ type: 'init' });
  }).finally(() => { $('bar').style.width = 0; $('go').disabled = $('sample').disabled = $('pick').disabled = false; label(); });
}
const label = () => { const on = mode === 'live' || mode === 'video'; $('gotext').textContent = on ? 'Stop' : 'Start camera'; $('go').classList.toggle('on', on); $('tag').textContent = { idle: 'Sample photo', live: 'Live camera', video: 'Your video', photo: 'Photo', stopped: 'Stopped' }[mode]; };
function reset() { job++; tracker = new Tracker(); records = []; items = []; dets = []; map = null; lastText = ''; busy = false; walkway(); ctx.clearRect(0, 0, 1e4, 1e4); }
async function send(src, fresh) {
  if (busy) return; busy = true; const id = job, [w, h] = size(), k = Math.min(1, 768 / Math.max(w, h)), c = new OffscreenCanvas(Math.round(w * k), Math.round(h * k)), x = c.getContext('2d');
  if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(src, 0, 0, c.width, c.height);
  const bitmap = c.transferToImageBitmap(); worker.postMessage({ type: 'frame', bitmap, fresh, view: $('deep').checked, job: id }, [bitmap]);
}
let shownMs = 0;
function result(d) {
  if (d.job !== job) return; busy = false; const t = performance.now() / 1000; if (d.map) map = d.map;
  dets = tracker.update(d.dets.map(o => ({ ...o, raw: o.depth, depth: o.depth * scale })), t);
  for (const o of dets) records.push({ label: o.label, conf: o.conf, depth: o.depth, cx: (o.box[0] + o.box[2]) / 2, t, id: o.id });
  records = records.filter(r => r.t >= t - LONG); items = priorities(records, t); draw(); walkway();
  if (mode === 'photo') { announce(true); status(`${dets.length} ${dets.length === 1 ? 'object' : 'objects'} found in ${Math.round(d.ms)} ms.`); }
  else { announce(); shownMs = shownMs ? shownMs * .9 + d.ms * .1 : d.ms; status(`Looking ${(1000 / Math.max(33, shownMs)).toFixed(shownMs > 400 ? 1 : 0)} times a second on your ${d.gpu ?? gpu ? 'graphics chip' : 'processor'}.`); }
}
let gpu = false;
(function loop() { if ((mode === 'live' || mode === 'video') && !busy && video.readyState >= 2 && !document.hidden && !video.paused) send(video, false); requestAnimationFrame(loop); })();

// ---------- sources
function halt() { stream?.getTracks().forEach(t => t.stop()); stream = null; video.pause(); video.srcObject = null; video.removeAttribute('src'); if (fileUrl) { URL.revokeObjectURL(fileUrl); fileUrl = null; } window.speechSynthesis?.cancel(); wake?.release?.().catch(() => {}); wake = null; $('flip').hidden = true; }
const show = v => { video.hidden = !v; still.hidden = v; };
async function camera() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot open a camera here. Use a photo or video instead.');
  stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } } });
  const f = stream.getVideoTracks()[0].getSettings().facingMode; mirror = f ? f === 'user' : !matchMedia('(pointer:coarse)').matches; video.classList.toggle('flip', mirror);
  stream.getVideoTracks()[0].onended = () => { if (mode === 'live') stop('The camera was disconnected.'); };
  video.srcObject = stream; await video.play(); navigator.wakeLock?.request('screen').then(w => { wake = w; }).catch(() => {});
  navigator.mediaDevices.enumerateDevices().then(d => { $('flip').hidden = d.filter(x => x.kind === 'videoinput').length < 2 || mode !== 'live'; });
}
const why = e => ({ NotAllowedError: 'Camera access is blocked. Allow it in the address bar, then press Start again.', NotFoundError: 'No camera was found. Use a photo or video instead.', NotReadableError: 'Another app is using the camera. Close it, then press Start again.' })[e.name] ?? e.message;
async function live() {
  speak('Starting', 'en', true);
  try { gpu = await boot(); halt(); reset(); await camera(); mode = 'live'; show(true); status('Looking.'); $('line').textContent = ''; } catch (e) { halt(); show(false); if (mode === 'live') mode = 'stopped'; status(why(e)); }
  label();
}
function stop(note) { halt(); job++; busy = false; mode = 'stopped'; items = []; dets = []; walkway(); show(false); still.hidden = true; ctx.clearRect(0, 0, 1e4, 1e4); $('line').textContent = ''; document.querySelector('.say').classList.remove('hot'); status(note || 'Stopped. The camera is off.'); label(); }
async function photo(src, alt) {
  try { gpu = await boot(); halt(); reset(); mirror = false; video.classList.remove('flip'); still.src = src; still.alt = alt; await still.decode(); mode = 'photo'; show(false); label(); status('Looking at the photo.'); await send(still, true); } catch (e) { status(e.name === 'EncodingError' ? 'This photo format cannot be opened. Try a JPG or PNG.' : why(e)); }
}
async function clip(file) {
  try { gpu = await boot(); halt(); reset(); mirror = false; video.classList.remove('flip'); fileUrl = URL.createObjectURL(file); video.src = fileUrl; video.loop = true; await video.play(); mode = 'video'; show(true); label(); } catch (e) { status('This video cannot be played here. Try an MP4.'); }
}
$('go').onclick = () => mode === 'live' || mode === 'video' ? stop() : live();
$('sample').onclick = () => photo('samples/street.jpg', 'Sample street photo: people on a pavement beside a bus');
$('pick').onclick = () => $('file').click();
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; f.type.startsWith('video') ? clip(f) : photo(URL.createObjectURL(f), 'Your photo'); };
$('flip').onclick = async () => { facing = facing === 'user' ? 'environment' : 'user'; await live(); };
$('deep').onchange = () => { if (mode === 'idle') $('sample').click(); else draw(); };
$('lang').onchange = () => { const l = $('lang').value; store.set('nav-lang', l); if (!hasVoice(l)) status('This device has no voice for that language, so it will speak English and show the text.'); announce(true); };
$('voice').onchange = () => { if (!$('voice').checked) window.speechSynthesis?.cancel(); };
$('beep').onchange = () => { if ($('beep').checked) { audio ??= new AudioContext(); audio.resume(); } };
$('cal').onclick = () => {
  const d = dets.filter(o => sector((o.box[0] + o.box[2]) / 2) === 'center').sort((a, b) => a.raw - b.raw)[0];
  if (mode !== 'live') return status('Start the camera, stand 2 meters from an object straight ahead, then press Set 2 meters.');
  if (!d) return status('Nothing is straight ahead. Point the camera at a person or chair 2 meters away.');
  scale = Math.min(3, Math.max(.3, 2 / d.raw)); store.set('nav-scale', scale); records = []; status(`Saved. The ${d.label} ahead now counts as 2 meters.`);
};
addEventListener('resize', () => { if (mode !== 'stopped') draw(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) window.speechSynthesis?.cancel(); });

// ---------- first view: a saved result from this app on the sample photo
const NAMES = { near: 'How close it is', approach: 'Coming towards you', center: 'Straight ahead', persistence: 'Seen for a while', recent: 'Seen just now', confidence: 'Model is sure', risk: 'Type of object' };
$('weights').innerHTML = Object.entries(WEIGHTS).map(([k, w]) => `<li><span>${NAMES[k]}</span><i style="width:${w / .34 * 100}%"></i><b>${Math.round(w * 100)}</b></li>`).join('');
$('lang').value = ['en', 'te', 'hi'].includes(store.get('nav-lang', 'en')) ? store.get('nav-lang', 'en') : 'en';
const SAVED = [['person', .88, 3.2, [.058, .043, .302, .873]], ['person', .84, 3.7, [.273, .058, .423, .813]], ['bus', .75, 5.9, [.02, 0, .993, .602]], ['person', .64, 2.6, [0, .299, .088, .824]], ['person', .87, 6.5, [.828, .038, 1, .834]]];
function first() { if (mode !== 'idle') return; dets = SAVED.map(([label, conf, depth, box], i) => ({ label, conf, depth, raw: depth, box, id: i })); items = priorities(dets.map(d => ({ ...d, cx: (d.box[0] + d.box[2]) / 2, t: 0 })), 0); draw(); walkway(); const l = $('lang').value; $('line').textContent = message(items, { lang: l }); $('line').lang = l; }
still.complete ? first() : still.addEventListener('load', first, { once: true }); document.fonts?.ready.then(() => mode === 'idle' && first());

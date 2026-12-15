// Runs both models off the main thread. Frames stay in this browser tab.
import { decode, boxDepth } from './core.js';
const V = '1.31.1', CDN = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${V}/dist/`;
const FILES = { yolo: ['models/yolo11n.onnx', 10801451], depth: ['models/depth-metric-q4.onnx', 27434460] };
let ort, yolo, depth, map, frame = 0, depthMs = 999, gpu = false;

async function load(name, onBytes) {
  const [path, size] = FILES[name], url = new URL(path, import.meta.url).href;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Model file ${path} did not load (${res.status})`);
  const out = new Uint8Array(size), reader = res.body.getReader(); let at = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; if (at + value.length > size) throw new Error(`Model file ${path} has the wrong size`); out.set(value, at); at += value.length; onBytes(value.length); }
  if (at !== size) throw new Error(`Model file ${path} was cut off`);
  return out;
}
async function init() {
  let got = 0; const total = FILES.yolo[1] + FILES.depth[1], tick = n => { got += n; postMessage({ type: 'progress', got, total }); };
  const [lib, a, b] = await Promise.all([import(/* webpackIgnore: true */ CDN + 'ort.webgpu.min.mjs'), load('yolo', tick), load('depth', tick)]);
  ort = lib; ort.env.wasm.wasmPaths = CDN; ort.env.logLevel = 'error';
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
  postMessage({ type: 'starting' });
  const make = async ep => { const o = { executionProviders: [ep], graphOptimizationLevel: 'all' }; yolo = await ort.InferenceSession.create(a.slice(), o); depth = await ort.InferenceSession.create(b.slice(), o); };
  const adapter = await navigator.gpu?.requestAdapter().catch(() => null);
  if (adapter) { try { await make('webgpu'); gpu = true; await run(new OffscreenCanvas(64, 48), true); } catch (e) { console.warn('WebGPU failed, using CPU', e); gpu = false; frame = 0; map = null; } }
  if (!gpu) await make('wasm');
  postMessage({ type: 'ready', gpu });
}
function tensor(img, w, h, norm) {
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, n = w * h, f = new Float32Array(3 * n), m = norm ? [.485, .456, .406] : [0, 0, 0], s = norm ? [.229, .224, .225] : [1, 1, 1];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) f[k * n + i] = (d[i * 4 + k] / 255 - m[k]) / s[k];
  return new ort.Tensor('float32', f, [1, 3, h, w]);
}
const fit = (w, h, long, step) => { const k = long / Math.max(w, h); return [w, h].map(v => Math.max(step, Math.round(v * k / step) * step)); };
async function run(img, fresh) {
  const t0 = performance.now(), [w, h] = fit(img.width, img.height, 512, 32);
  const input = tensor(img, w, h, false), o = (await yolo.run({ [yolo.inputNames[0]]: input }))[yolo.outputNames[0]];
  const dets = decode(o.data, o.dims, w, h); o.dispose?.();
  // Depth is the slow model. Fast devices run it on every frame, others on every third.
  if (fresh || !map || frame++ % (depthMs < 150 ? 1 : 3) === 0) {
    const t1 = performance.now(), [dw, dh] = fit(img.width, img.height, gpu ? 504 : 420, 14), r = (await depth.run({ pixel_values: tensor(img, dw, dh, true) })).depth;
    map = { data: Float32Array.from(r.data), w: dw, h: dh }; r.dispose?.(); depthMs = performance.now() - t1;
  }
  for (const d of dets) d.depth = boxDepth(map.data, map.w, map.h, d.box);
  return { dets, ms: performance.now() - t0 };
}
onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') return await init();
    const { bitmap, fresh, view, job } = data, r = await run(bitmap, fresh); bitmap.close();
    postMessage({ type: 'result', job, ...r, map: view || fresh ? map : null });
  } catch (e) { postMessage({ type: 'error', stage: data.type, job: data.job, text: String(e?.message || e) }); }
};

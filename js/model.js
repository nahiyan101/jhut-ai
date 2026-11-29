/* Jhut AI fabric model loader.
   Looks for the files from the Kaggle notebook in /model:
     model.json (+ .bin)  -> TensorFlow.js graph model (preferred)
     model.tflite         -> TFLite model via tfjs-tflite
     labels.json, metrics.json
   If none are there, the site runs in demo mode and says so. */
(function (J) {
  'use strict';
  const TFJS = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
  const TFLITE = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-tflite@0.0.1-alpha.10/dist/tf-tflite.min.js';
  const TFLITE_WASM = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-tflite@0.0.1-alpha.10/dist/';
  const M = J.model = { status: 'loading', kind: null, labels: J.CLASSES.slice(), metrics: null, net: null, size: 224 };
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  const exists = async p => { try { const r = await fetch(p, { method: 'HEAD', cache: 'no-store' }); return r.ok; } catch (e) { return false; } };
  const json = async p => { try { const r = await fetch(p, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const norm = s => (s === 'cord' ? 'corduroy' : s);

  M.load = async function () {
    M.metrics = await json('model/metrics.json');
    const labels = await json('model/labels.json');
    if (Array.isArray(labels) && labels.length) M.labels = labels.map(norm);
    if (M.metrics && M.metrics.input_size) M.size = M.metrics.input_size;
    M.found = false;
    try {
      if (await exists('model/model.json')) {
        M.found = true;
        await script(TFJS); M.net = await tf.loadGraphModel('model/model.json'); M.kind = 'tfjs';
      } else if (await exists('model/model.tflite')) {
        M.found = true;
        await script(TFJS); await script(TFLITE); tflite.setWasmPath(TFLITE_WASM);
        M.net = await tflite.loadTFLiteModel('model/model.tflite'); M.kind = 'tflite';
      }
    } catch (e) { console.warn('[Jhut AI] model load failed, demo mode', e); M.net = null; M.err = String(e && e.message || e); }
    M.status = M.net ? 'live' : 'demo';
    if (M.net) { try { await M.predict(document.createElement('canvas')); } catch (e) { } } // warm-up
    document.dispatchEvent(new CustomEvent('jhut:model'));
    return M.status;
  };

  // crop a square around the detected scrap and classify it; returns [{k,p}] sorted
  const crop = document.createElement('canvas');
  M.predict = async function (cv, box) {
    if (!M.net) return null;
    const S = M.size; crop.width = crop.height = S;
    const c = crop.getContext('2d');
    if (cv.width && cv.height) {
      const b = box || { x: 0, y: 0, w: cv.width, h: cv.height }, side = Math.min(Math.max(b.w, b.h), cv.width, cv.height);
      const sx = Math.max(0, Math.min(cv.width - side, b.x + b.w / 2 - side / 2)), sy = Math.max(0, Math.min(cv.height - side, b.y + b.h / 2 - side / 2));
      c.drawImage(cv, sx, sy, side, side, 0, 0, S, S);
    }
    const probs = tf.tidy(() => {
      const x = tf.browser.fromPixels(crop).toFloat().expandDims(0); // raw 0-255: EfficientNet normalises inside the model
      let out = M.net.predict(x);
      if (!(out instanceof tf.Tensor)) out = Array.isArray(out) ? out[0] : Object.values(out)[0];
      let p = out.squeeze();
      const s = p.sum().dataSync()[0]; if (Math.abs(s - 1) > .05) p = tf.softmax(p);
      return p.dataSync();
    });
    return Array.from(probs).map((p, i) => ({ k: M.labels[i] || 'class ' + i, p })).sort((a, b) => b.p - a.p);
  };
})(window.J);

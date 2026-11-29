/* Jhut AI fabric model loader.
   Looks for the files from the Kaggle notebook in /model:
     model.json (+ .bin)  -> TensorFlow.js graph model
     model.tflite         -> LiteRT.js (Google's current web runtime for .tflite)
     labels.json, metrics.json
   If none load, the site runs in demo mode and says so. */
(function (J) {
  'use strict';
  const TFJS = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
  const LITERT = 'https://cdn.jsdelivr.net/npm/@litertjs/core@2.6.0';
  const M = J.model = { status: 'loading', kind: null, labels: J.CLASSES.slice(), metrics: null, net: null, size: 224, found: false };
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  const exists = async p => { try { const r = await fetch(p, { method: 'HEAD', cache: 'no-store' }); return r.ok; } catch (e) { return false; } };
  const json = async p => { try { const r = await fetch(p, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const norm = s => (s === 'cord' ? 'corduroy' : s);

  M.load = async function () {
    M.metrics = await json('model/metrics.json');
    const labels = await json('model/labels.json');
    if (Array.isArray(labels) && labels.length) M.labels = labels.map(norm);
    if (M.metrics && M.metrics.input_size) M.size = M.metrics.input_size;
    try {
      if (await exists('model/model.tflite')) {
        M.found = true;
        const L = await import(LITERT + '/+esm');
        await L.loadLiteRt(LITERT + '/wasm/');
        M.net = await L.loadAndCompile('model/model.tflite', { accelerator: 'wasm' });
        M.L = L; M.kind = 'litert';
      } else if (await exists('model/model.json')) {
        M.found = true;
        await script(TFJS); M.net = await tf.loadGraphModel('model/model.json'); M.kind = 'tfjs';
      }
      if (M.net) { const t = document.createElement('canvas'); t.width = t.height = 64; await M.predict(t); } // warm-up, also proves it runs
    } catch (e) { console.warn('[Jhut AI] model load failed, demo mode', e); M.net = null; M.kind = null; M.err = String(e && e.message || e); }
    M.status = M.net ? 'live' : 'demo';
    document.dispatchEvent(new CustomEvent('jhut:model'));
    return M.status;
  };

  const softmax = a => { const mx = Math.max(...a), e = a.map(v => Math.exp(v - mx)), s = e.reduce((x, y) => x + y, 0); return e.map(v => v / s); };
  // crop a square around the detected scrap and classify it; returns [{k,p}] sorted
  const crop = document.createElement('canvas');
  M.predict = async function (cv, box) {
    if (!M.net) return null;
    const S = M.size; crop.width = crop.height = S;
    const c = crop.getContext('2d', { willReadFrequently: true });
    const b = box || { x: 0, y: 0, w: cv.width, h: cv.height }, side = Math.min(Math.max(b.w, b.h), cv.width, cv.height);
    const sx = Math.max(0, Math.min(cv.width - side, b.x + b.w / 2 - side / 2)), sy = Math.max(0, Math.min(cv.height - side, b.y + b.h / 2 - side / 2));
    c.drawImage(cv, sx, sy, side, side, 0, 0, S, S);
    let probs;
    if (M.kind === 'litert') {
      const d = c.getImageData(0, 0, S, S).data, a = new Float32Array(S * S * 3);
      for (let i = 0, j = 0; i < d.length; i += 4) { a[j++] = d[i]; a[j++] = d[i + 1]; a[j++] = d[i + 2]; } // raw 0-255, EfficientNet normalises inside
      const inp = new M.L.Tensor(a, [1, S, S, 3]);
      const res = await M.net.run(inp);
      try { inp.delete(); } catch (e) { }
      const outs = Array.isArray(res) ? res : res && typeof res === 'object' && !res.toTypedArray ? Object.values(res) : [res];
      let o = outs[0]; if (o.moveTo) { try { o = await o.moveTo('wasm'); } catch (e) { } }
      probs = Array.from(o.toTypedArray());
      outs.forEach(t => { try { t.delete(); } catch (e) { } }); try { if (o !== outs[0]) o.delete(); } catch (e) { }
    } else {
      probs = tf.tidy(() => {
        let out = M.net.predict(tf.browser.fromPixels(crop).toFloat().expandDims(0));
        if (!(out instanceof tf.Tensor)) out = Array.isArray(out) ? out[0] : Object.values(out)[0];
        return Array.from(out.squeeze().dataSync());
      });
    }
    const s = probs.reduce((x, y) => x + y, 0); if (Math.abs(s - 1) > .05 || probs.some(v => v < 0)) probs = softmax(probs);
    return probs.map((p, i) => ({ k: M.labels[i] || 'class ' + i, p })).sort((a, b) => b.p - a.p);
  };
})(window.J);

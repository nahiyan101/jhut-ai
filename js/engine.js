/* Jhut AI engine: domain data, colour analysis, scrap detection, binning, storage.
   Everything here runs in the browser; no server needed. */
window.J = window.J || {};
(function (J) {
  'use strict';
  // ---------- helpers ----------
  J.$ = s => document.querySelector(s);
  J.$$ = s => Array.from(document.querySelectorAll(s));
  J.bnNum = x => String(x).replace(/[0-9]/g, d => '০১২৩৪৫৬৭৮৯'[d]);
  J.tk = v => '৳' + Math.round(v).toLocaleString('en-IN');
  J.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  J.rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const rgbHex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  J.shade = (h, a) => rgbHex(...hexRgb(h).map(v => a >= 0 ? v + (255 - v) * a : v * (1 + a)));
  function hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s, l]; }

  // ---------- domain data ----------
  // Model classes: the 6 folders of the Kaggle "fabric classification" dataset (alphabetical, same order as labels.json)
  J.CLASSES = ['canvas', 'corduroy', 'denim', 'fleece', 'rfd', 'twill'];
  J.FAB = {
    canvas: { en: 'Canvas', bn: 'ক্যানভাস', fibre: 'Likely cotton' },
    corduroy: { en: 'Corduroy', bn: 'কর্ডুরয়', fibre: 'Likely cotton' },
    denim: { en: 'Denim', bn: 'ডেনিম', fibre: 'Likely cotton' },
    fleece: { en: 'Fleece', bn: 'ফ্লিস', fibre: 'Likely polyester' },
    rfd: { en: 'RFD (undyed)', bn: 'আরএফডি (অরঞ্জিত)', fibre: 'Likely cotton, undyed' },
    twill: { en: 'Twill', bn: 'টুইল', fibre: 'Likely cotton' }
  };
  J.CN = { White: 'সাদা', Cream: 'ক্রিম', Black: 'কালো', Grey: 'ধূসর', Navy: 'নেভি', Blue: 'নীল', Red: 'লাল', Maroon: 'মেরুন', Pink: 'গোলাপি', Orange: 'কমলা', Brown: 'বাদামি', Khaki: 'খাকি', Yellow: 'হলুদ', Green: 'সবুজ', Purple: 'বেগুনি', 'Mixed / print': 'মিশ্র / প্রিন্ট' };
  const FAM = { White: 'W', Cream: 'W', Black: 'K', Grey: 'G', Navy: 'B', Blue: 'B', Red: 'R', Maroon: 'R', Pink: 'R', Orange: 'O', Brown: 'O', Khaki: 'O', Yellow: 'Y', Green: 'N', Purple: 'P' };
  // Indicative prices in Tk/kg. Mixed jhut ≈ $235/t, sorted white cotton ≈ $600/t (CPD / Financial Express via proposal). Validate in pilots.
  J.BINS = {
    1: { en: 'White cotton', bn: 'সাদা সুতি', c: '#efe9da', ink: '#17150f', p: 73 },
    2: { en: 'Dark cotton', bn: 'গাঢ় সুতি', c: '#2d3a4f', ink: '#fff8ea', p: 46 },
    3: { en: 'Denim', bn: 'ডেনিম', c: '#3c5a8a', ink: '#fff8ea', p: 48 },
    4: { en: 'Coloured cotton', bn: 'রঙিন সুতি', c: '#d0563b', ink: '#fff8ea', p: 52 },
    5: { en: 'Fleece / synthetic', bn: 'ফ্লিস / সিনথেটিক', c: '#7c818b', ink: '#fff8ea', p: 26 },
    6: { en: 'Mixed / print', bn: 'মিশ্র / প্রিন্ট', c: '#9a6fb0', ink: '#fff8ea', p: 22 }
  };
  J.MIXED_PRICE = 29;
  // Climate factors per kg of cotton kept in local recycling instead of virgin cotton.
  // PLACEHOLDERS: replace with sourced lifecycle figures (Phase B, item 9) before the pitch.
  J.CO2_PER_KG = 2.0;
  J.WATER_L_PER_KG = 1000;
  J.FACTORS_SOURCED = false;
  J.LOW_CONF = 0.6;

  // ---------- colour analysis (real pixel analysis, no training needed) ----------
  function cname(r, g, b) {
    const [h, s, l] = hsl(r, g, b);
    if (l < .1 || (s < .18 && l < .22)) return 'Black';
    if ((l > .85 && s < .35) || (l > .78 && s < .15)) return 'White';
    if (s < .15) return 'Grey';
    if (h < 15 || h >= 345) return l < .3 ? 'Maroon' : l > .72 ? 'Pink' : 'Red';
    if (h < 45) return l > .75 ? 'Cream' : l < .45 ? 'Brown' : s > .5 ? 'Orange' : 'Khaki';
    if (h < 70) return l > .75 ? 'Cream' : l < .35 ? 'Brown' : s < .45 ? 'Khaki' : 'Yellow';
    if (h < 170) return 'Green';
    if (h < 255) return l < .33 ? 'Navy' : 'Blue';
    if (h < 290) return 'Purple';
    return l > .6 ? 'Pink' : l < .3 ? 'Maroon' : 'Pink';
  }
  // box = {x,y,w,h} in canvas pixels; analyses the centre of the detected scrap
  J.colour = function (cv, box) {
    const b = box || { x: cv.width * .2, y: cv.height * .2, w: cv.width * .6, h: cv.height * .6 };
    const ix = Math.round(b.x + b.w * .15), iy = Math.round(b.y + b.h * .15), iw = Math.max(4, Math.round(b.w * .7)), ih = Math.max(4, Math.round(b.h * .7));
    const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(ix, iy, iw, ih).data;
    const t = {}, sm = {}; let n = 0;
    const step = Math.max(4, Math.floor(d.length / 4 / 6000) * 4);
    for (let i = 0; i < d.length; i += step) {
      const nm = cname(d[i], d[i + 1], d[i + 2]); t[nm] = (t[nm] || 0) + 1;
      const s = sm[nm] = sm[nm] || [0, 0, 0]; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++;
    }
    const names = Object.keys(t).sort((a, b) => t[b] - t[a]), fam = {};
    names.forEach(m => fam[FAM[m]] = (fam[FAM[m]] || 0) + t[m]);
    const top = names[0];
    return {
      top, purity: fam[FAM[top]] / n, family: FAM[top],
      hex: rgbHex(...sm[top].map(v => v / t[top])),
      shares: names.filter(m => t[m] / n >= .03).slice(0, 3).map(m => ({ m, p: t[m] / n, hex: rgbHex(...sm[m].map(v => v / t[m])) }))
    };
  };

  // ---------- scrap detection: finds the fabric against the sorting table ----------
  const det = document.createElement('canvas'); det.width = det.height = 96;
  J.detect = function (cv) {
    const x = det.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, 96, 96);
    const d = x.getImageData(0, 0, 96, 96).data, S = 96;
    // background = border pixels
    let br = 0, bg = 0, bb = 0, bn = 0; const border = [];
    for (let i = 0; i < S; i++) for (const [px, py] of [[i, 0], [i, S - 1], [0, i], [S - 1, i]]) { const k = (py * S + px) * 4; br += d[k]; bg += d[k + 1]; bb += d[k + 2]; bn++; border.push(k); }
    br /= bn; bg /= bn; bb /= bn;
    let sd = 0; border.forEach(k => sd += (d[k] - br) ** 2 + (d[k + 1] - bg) ** 2 + (d[k + 2] - bb) ** 2); sd = Math.sqrt(sd / bn);
    const thr = Math.max(34, sd * 2.2);
    const rows = new Array(S).fill(0), cols = new Array(S).fill(0); let on = 0;
    for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) {
      const k = (yy * S + xx) * 4, dist = Math.sqrt((d[k] - br) ** 2 + (d[k + 1] - bg) ** 2 + (d[k + 2] - bb) ** 2);
      if (dist > thr) { rows[yy]++; cols[xx]++; on++; }
    }
    const cover = on / (S * S);
    if (cover < .05 || sd > 60) return null;
    const lim = 3, f = a => a.findIndex(v => v > lim), l = a => S - 1 - a.slice().reverse().findIndex(v => v > lim);
    const y0 = f(rows), y1 = l(rows), x0 = f(cols), x1 = l(cols);
    if (y0 < 0 || x0 < 0 || y1 - y0 < 8 || x1 - x0 < 8) return null;
    const k = cv.width / S;
    return { x: x0 * k, y: y0 * k, w: (x1 - x0 + 1) * k, h: (y1 - y0 + 1) * k, cover };
  };
  J.iou = (a, b) => { if (!a || !b) return 0; const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), i = x * y; return i / (a.w * a.h + b.w * b.h - i); };

  // ---------- grade, bin, value ----------
  J.decide = function (fabric, col) {
    const mixed = col.purity < .62, cn = mixed ? 'Mixed / print' : col.top, grade = col.purity >= .85 ? 'A' : mixed ? 'C' : 'B';
    let bin;
    if (mixed) bin = 6;
    else if (fabric === 'fleece') bin = 5;
    else if (fabric === 'denim') bin = 3;
    else if (col.family === 'W') bin = 1;
    else if (['Black', 'Navy', 'Maroon', 'Brown', 'Grey'].includes(col.top)) bin = 2;
    else bin = 4;
    return { cn, grade, bin, price: J.BINS[bin].p * (grade === 'B' ? .85 : 1) };
  };
  J.why = function (it) {
    const parts = [`${Math.round(it.col.purity * 100)}% of the scrap is one colour family (${it.col.top})`];
    if (it.bin === 6) parts.push('below 62% purity, so it counts as mixed / print');
    else if (it.bin === 5) parts.push('fleece is usually synthetic, so it is kept away from cotton bales');
    else if (it.bin === 3) parts.push('denim is sold as its own grade');
    else if (it.bin === 1) parts.push('white and undyed cotton is the highest-value grade');
    parts.push(`fabric model is ${Math.round(it.pr[0].p * 100)}% sure it is ${J.FAB[it.f].en.toLowerCase()}`);
    return parts.join(' · ');
  };

  // ---------- sample scraps (drawn, clearly labelled as samples) ----------
  J.SAMPLES = [
    { t: 'rfd', c: '#f1ece0', s: 11, name: 'Undyed RFD cotton' },
    { t: 'denim', c: '#2b3d63', s: 22, name: 'Indigo denim' },
    { t: 'twill', c: '#b59a6a', s: 33, name: 'Khaki twill' },
    { t: 'fleece', c: '#8a8f96', s: 44, name: 'Grey fleece' },
    { t: 'corduroy', c: '#6b4a2b', s: 55, name: 'Brown corduroy' },
    { t: 'canvas', c: '#1f2d4d', s: 66, name: 'Navy canvas' },
    { t: 'twill', print: ['#ece6d6', '#c0392b', '#1f6f8b'], c: '#ece6d6', s: 77, name: 'Printed twill' },
    { t: 'rfd', c: '#e9dfc7', s: 88, name: 'Off-white RFD' },
    { t: 'denim', c: '#6d8fbd', s: 99, name: 'Light denim' },
    { t: 'twill', c: '#b5332e', band: '#f1eee6', s: 111, name: 'Red twill with white hem' }
  ];
  J.drawSample = function (cv, s) {
    const x = cv.getContext('2d'), W = cv.width, r = J.rng(s.s), k = W / 240;
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#cfccc3'; x.fillRect(0, 0, W, W);
    for (let i = 0; i < 50; i++) { x.fillStyle = `rgba(0,0,0,${.015 + r() * .02})`; x.fillRect(0, r() * W, W, k); }
    x.scale(k, k);
    const pts = [], rot = r() * Math.PI; for (let i = 0; i < 9; i++) { const a = rot + i / 9 * Math.PI * 2, d = 84 + r() * 16; pts.push([120 + Math.cos(a) * d, 120 + Math.sin(a) * d]); }
    const path = () => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); };
    x.save(); x.shadowColor = 'rgba(0,0,0,.28)'; x.shadowBlur = 8; x.shadowOffsetY = 3; path(); x.fillStyle = s.c; x.fill(); x.restore();
    x.save(); path(); x.clip(); const c = s.c;
    x.fillStyle = c; x.fillRect(0, 0, 240, 240);
    if (s.print) { const [a, b, d] = s.print; for (let y = 0; y < 240; y += 36) { x.fillStyle = b; x.fillRect(0, y, 240, 12); x.fillStyle = d; x.fillRect(0, y + 18, 240, 12); } }
    if (s.t === 'rfd') { for (let y = 0; y < 240; y += 3) { x.fillStyle = J.shade(c, y % 6 ? -.04 : .03); x.fillRect(0, y, 240, 1.5); } for (let q = 0; q < 240; q += 3) { x.fillStyle = 'rgba(120,100,60,.05)'; x.fillRect(q, 0, 1.2, 240); } for (let i = 0; i < 120; i++) { x.fillStyle = 'rgba(110,90,50,.18)'; x.fillRect(r() * 240, r() * 240, 1.4, 1.4); } }
    else if (s.t === 'denim') { x.strokeStyle = J.shade(c, .2); x.lineWidth = 1.4; for (let i = -240; i < 480; i += 4) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 240, 240); x.stroke(); } x.fillStyle = 'rgba(255,255,255,.3)'; for (let i = 0; i < 260; i++) x.fillRect(r() * 240, r() * 240, 1, 1); }
    else if (s.t === 'twill') { x.globalAlpha = s.print ? .35 : 1; for (let i = -300; i < 480; i += 3) { x.strokeStyle = J.shade(c, i % 2 ? -.12 : .08); x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 140, 240); x.stroke(); } x.globalAlpha = 1; if (s.band) { x.fillStyle = s.band; x.fillRect(0, 150, 240, 34); } }
    else if (s.t === 'canvas') { for (let y = 0; y < 240; y += 4) for (let q = 0; q < 240; q += 4) { x.fillStyle = J.shade(c, ((q + y) / 4) % 2 ? -.08 : .07); x.fillRect(q, y, 3.4, 3.4); } }
    else if (s.t === 'fleece') { x.globalAlpha = .55; for (let i = 0; i < 1600; i++) { x.fillStyle = J.shade(c, (r() - .5) * .26); x.beginPath(); x.arc(r() * 240, r() * 240, 1 + r() * 2.4, 0, 7); x.fill(); } x.globalAlpha = 1; }
    else if (s.t === 'corduroy') { for (let q = 0; q < 240; q += 6) { const g = x.createLinearGradient(q, 0, q + 6, 0); g.addColorStop(0, J.shade(c, -.18)); g.addColorStop(.5, J.shade(c, .16)); g.addColorStop(1, J.shade(c, -.18)); x.fillStyle = g; x.fillRect(q, 0, 6, 240); } }
    x.restore(); x.setTransform(1, 0, 0, 1, 0, 0);
  };
  // Demo predictions for the drawn samples only (the drawings are not real photos, so the real model is not used on them)
  J.presetPreds = function (type, seed) {
    const r = J.rng(seed * 7), top = .86 + r() * .11, o = J.CLASSES.filter(k => k !== type).sort(() => r() - .5), a = (1 - top) * .65;
    return [{ k: type, p: top }, { k: o[0], p: a }, { k: o[1], p: 1 - top - a }];
  };

  // ---------- storage (this browser only) ----------
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  };
  J.store = LS;
  J.b64e = obj => btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  J.b64d = s => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
})(window.J);

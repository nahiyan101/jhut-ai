/* Jhut AI app: routing, scan station, live camera, batch, passport, marketplace, impact, business, model card. */
(function (J) {
  'use strict';
  const { $, $$, tk, bnNum, esc, BINS, FAB } = J;
  let toastT;
  const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const fmt1 = v => (Math.round(v * 10) / 10).toLocaleString('en-IN');
  const bar = (l, p, c) => `<div class="bar"><span>${esc(l)}</span><span class="t"><i style="width:${Math.round(p * 100)}%;${c ? 'background:' + c : ''}"></i></span><span class="v">${Math.round(p * 100)}%</span></div>`;

  // ---------- routing ----------
  const VIEWS = ['home', 'scan', 'batch', 'market', 'impact', 'business', 'model'];
  function go() {
    let v = location.hash.slice(1); if (!VIEWS.includes(v)) v = 'home';
    VIEWS.forEach(x => $('#v-' + x).classList.toggle('on', x === v));
    $$('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + v));
    if (v !== 'scan') stopCam();
    if (v === 'market') drawTrend();
    window.scrollTo({ top: 0 });
  }
  window.addEventListener('hashchange', go);

  // ---------- state ----------
  let items = J.store.get('jhut.batch', []);
  let totals = J.store.get('jhut.totals', { n: 0, kg: 0, cot: 0 });
  let myLots = J.store.get('jhut.lots', []);
  let cur = null, busy = false;
  const save = () => { J.store.set('jhut.batch', items.slice(-120)); J.store.set('jhut.totals', totals); J.store.set('jhut.lots', myLots); };

  // ---------- hero ----------
  $('#heroBins').innerHTML = Object.entries(BINS).map(([k, b]) => `<div class="bin" style="background:${b.c};color:${b.ink}"><span class="n">${bnNum(k)}</span><span class="l">${b.en}<br>${b.bn}</span></div>`).join('');

  // ---------- scan station ----------
  const camc = $('#camc'), ov = $('#overlay'), octx = ov.getContext('2d');
  const pipe = i => $$('#pipe span').forEach((s, j) => s.classList.toggle('on', j < i));
  function blank(msg) { const x = camc.getContext('2d'); x.fillStyle = '#cfccc3'; x.fillRect(0, 0, 480, 480); x.fillStyle = '#5f5a4d'; x.font = '600 22px "Hind Siliguri",sans-serif'; x.textAlign = 'center'; x.fillText(msg || 'Place a scrap here', 240, 248); octx.clearRect(0, 0, 480, 480); }
  function drawBox(b, label, color) {
    octx.clearRect(0, 0, 480, 480); if (!b) return;
    octx.lineWidth = 4; octx.strokeStyle = '#17150f'; octx.strokeRect(b.x + 3, b.y + 3, b.w, b.h);
    octx.strokeStyle = color || '#f2a516'; octx.strokeRect(b.x, b.y, b.w, b.h);
    if (label) {
      octx.font = '700 17px "Hind Siliguri",sans-serif'; const w = octx.measureText(label).width + 18, ty = Math.max(0, b.y - 30);
      octx.fillStyle = '#17150f'; octx.fillRect(b.x + 2, ty + 2, w, 28); octx.fillStyle = color || '#f2a516'; octx.fillRect(b.x, ty, w, 28);
      octx.fillStyle = ['#f2a516', '#efe9da', '#f8e7ba', undefined].includes(color) ? '#17150f' : '#fff8ea'; octx.fillText(label, b.x + 9, ty + 20);
    }
  }
  function thumb() { const t = document.createElement('canvas'); t.width = t.height = 56; t.getContext('2d').drawImage(camc, 0, 0, 56, 56); return t.toDataURL('image/jpeg', .7); }

  async function scan(src) {
    if (busy) return; busy = true;
    try {
      if (src.sample) J.drawSample(camc, src.sample);
      else if (src.img) { const x = camc.getContext('2d'), m = src.img, s = Math.min(m.width, m.height); x.drawImage(m, (m.width - s) / 2, (m.height - s) / 2, s, s, 0, 0, 480, 480); }
      $('#cam').classList.add('scanning'); pipe(1); await sleep(250);
      let box = src.box || J.detect(camc);
      if (!box) box = { x: 40, y: 40, w: 400, h: 400, cover: .7, guessed: true }; // close-up photo: the whole frame is fabric
      drawBox(box); pipe(2); await sleep(250);
      const col = J.colour(camc, box); pipe(3); await sleep(250);
      let pr, mode;
      if (src.sample) { pr = J.presetPreds(src.sample.t, src.sample.s); mode = 'demo preset'; }
      else if (J.model.status === 'live') { pr = await J.model.predict(camc, box); mode = 'EfficientNet'; }
      else { pr = J.CLASSES.map(k => ({ k, p: 1 / 6 })); mode = 'no model loaded'; }
      pr = pr.filter(p => FAB[p.k]).slice(0, 3); if (!pr.length) pr = [{ k: 'twill', p: 0 }];
      pipe(4); await sleep(200);
      const f = pr[0].k, d = J.decide(f, col);
      const kg = src.sample ? Math.round((.4 + J.rng(src.sample.s * 3)() * 1.1) * 20) / 20 : Math.round((.25 + (box.cover || .4) * 1.5) * 20) / 20;
      animateScale(kg);
      cur = { id: Date.now(), th: thumb(), f, pr, col, kg, ...d, v: kg * d.price, mode, fixed: false, flag: pr[0].p < J.LOW_CONF };
      items.push(cur); totals.n++; totals.kg += kg; if (cur.bin <= 4) totals.cot += kg; save();
      pipe(6); drawBox(box, `Bin ${cur.bin} · ${FAB[f].en.split(' ')[0]} ${Math.round(pr[0].p * 100)}%`, cur.flag ? '#f8e7ba' : BINS[cur.bin].c);
      show(cur); renderAll();
    } catch (e) { console.error(e); toast('Scan failed. Try another photo.'); }
    $('#cam').classList.remove('scanning'); busy = false;
  }
  function animateScale(kg) { let t = 0; const el = $('#scale'), iv = setInterval(() => { t++; el.textContent = (t < 8 ? kg * t / 8 + (Math.random() - .5) * .04 : kg).toFixed(2) + ' kg'; if (t >= 8) clearInterval(iv); }, 60); }

  function show(it) {
    $('#empty').hidden = true; $('#res').hidden = false;
    const B = BINS[it.bin], F = FAB[it.f], v = $('#verdict');
    v.style.background = it.flag ? 'var(--butter)' : B.c; v.style.color = it.flag ? 'var(--ink)' : B.ink;
    $('#vNum').textContent = it.flag ? '?' : bnNum(it.bin);
    $('#vBn').textContent = it.flag ? `যাচাই করুন · সম্ভবত বিন ${bnNum(it.bin)}` : `বিন ${bnNum(it.bin)} → ${it.bin === 6 ? 'মিশ্র / প্রিন্ট' : F.bn} · ${J.CN[it.cn] || ''} · গ্রেড ${it.grade}`;
    $('#vEn').textContent = `Bin ${it.bin} · ${B.en} · ${it.cn} · Grade ${it.grade}${it.flag ? ' · needs a person to check' : ''}`;
    $('#mode').textContent = it.fixed ? 'corrected by worker' : it.mode; $('#mode').className = 'chip ' + (it.mode === 'EfficientNet' && !it.fixed ? 'ok' : 'warn');
    $('#fab').textContent = `${F.en} · ${Math.round(it.pr[0].p * 100)}%`;
    $('#fabBars').innerHTML = it.pr.map(p => bar(FAB[p.k].en.split(' ')[0], p.p)).join('');
    $('#fibre').textContent = F.fibre + '. Fibre blend not confirmed by camera (near-infrared in phase 2).';
    $('#sw').style.background = it.bin === 6 ? `linear-gradient(135deg,${it.col.shares.map(s => s.hex).join(',')})` : it.col.hex;
    $('#col').textContent = `${it.cn} · ${J.CN[it.cn] || ''}`;
    $('#colBars').innerHTML = it.col.shares.map(s => bar(s.m, s.p, s.hex)).join('');
    $('#grade').textContent = 'Grade ' + it.grade; $('#purity').textContent = `${Math.round(it.col.purity * 100)}% colour purity · A ≥ 85%, B ≥ 62%`;
    $('#val').textContent = `${tk(it.price)}/kg · ${tk(it.v)}`; $('#valCmp').textContent = `${it.kg.toFixed(2)} kg (simulated scale) · sold mixed: ${tk(it.kg * J.MIXED_PRICE)}`;
    $('#flag').hidden = !it.flag || it.fixed;
    $('#why').textContent = 'Why: ' + J.why(it);
    $('#fixSel').innerHTML = J.CLASSES.map(k => `<option value="${k}"${k === it.f ? ' selected' : ''}>${FAB[k].en} · ${FAB[k].bn}</option>`).join('');
    $('#fixMsg').textContent = it.fixed ? '✓ Saved as new training data' : '';
  }
  $('#fixSel').addEventListener('change', e => {
    if (!cur || e.target.value === cur.f) return;
    const k = e.target.value, oldCot = cur.bin <= 4;
    cur.f = k; cur.pr = [{ k, p: 1 }, ...cur.pr.filter(p => p.k !== k).slice(0, 2).map(p => ({ k: p.k, p: 0 }))];
    Object.assign(cur, J.decide(k, cur.col)); cur.v = cur.kg * cur.price; cur.fixed = true; cur.flag = false;
    if (oldCot && cur.bin > 4) totals.cot -= cur.kg; if (!oldCot && cur.bin <= 4) totals.cot += cur.kg;
    const i = items.findIndex(x => x.id === cur.id); if (i >= 0) items[i] = cur;
    save(); show(cur); renderAll(); toast('Correction saved to the training set');
  });

  // tray, upload, demo
  J.SAMPLES.forEach(s => { const c = document.createElement('canvas'); c.width = c.height = 120; J.drawSample(c, s); c.tabIndex = 0; c.title = s.name; c.setAttribute('role', 'button'); c.setAttribute('aria-label', 'Scan sample: ' + s.name); c.onclick = () => { stopCam(); scan({ sample: s }); }; c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.onclick(); } }; $('#tray').appendChild(c); });
  $('#file').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; stopCam(); const u = URL.createObjectURL(f), m = new Image(); m.onload = () => { scan({ img: m }); URL.revokeObjectURL(u); }; m.src = u; e.target.value = ''; });
  $('#demoBtn').addEventListener('click', async () => { stopCam(); const b = $('#demoBtn'); b.disabled = true; for (const s of J.SAMPLES) { await scan({ sample: s }); await sleep(650); } b.disabled = false; toast('Batch done. Open the Batch tab for the passport.'); });

  // ---------- live camera: detect, wait until the scrap is still, scan once, re-arm when removed ----------
  let stream = null, loop = null, prev = null, stable = 0, gone = 0, armed = true;
  const video = $('#video');
  async function startCam() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('This browser cannot open a camera here. Use Upload photo.'); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false }); }
    catch (e) { toast('Camera blocked. Allow camera access, or use Upload photo.'); return; }
    video.srcObject = stream; await video.play().catch(() => { });
    $('#camBtn').textContent = 'Stop camera'; $('#camLab').textContent = 'LIVE · place one scrap on a plain table';
    armed = true; stable = 0; prev = null;
    loop = setInterval(tick, 450);
  }
  function stopCam() {
    if (loop) clearInterval(loop); loop = null;
    if (stream) stream.getTracks().forEach(t => t.stop()); stream = null;
    $('#camBtn').textContent = 'Start live camera'; $('#camLab').textContent = 'Sorting table camera';
  }
  function tick() {
    if (busy || !video.videoWidth) return;
    const x = camc.getContext('2d'), vw = video.videoWidth, vh = video.videoHeight, s = Math.min(vw, vh);
    x.drawImage(video, (vw - s) / 2, (vh - s) / 2, s, s, 0, 0, 480, 480);
    const box = J.detect(camc);
    if (box) {
      gone = 0; stable = J.iou(box, prev) > .82 ? stable + 1 : 0; prev = box;
      if (armed) drawBox(box, stable >= 1 ? 'Hold still…' : 'Scrap found', '#f2a516');
      if (armed && stable >= 3) { armed = false; scan({ box }); }
    } else {
      prev = null; stable = 0; gone++;
      if (gone >= 2) { armed = true; octx.clearRect(0, 0, 480, 480); }
    }
  }
  $('#camBtn').addEventListener('click', () => stream ? stopCam() : startCam());

  // ---------- batch, ledger, summary ----------
  function tot() {
    const kg = items.reduce((a, b) => a + b.kg, 0), val = items.reduce((a, b) => a + b.v, 0), by = {}, g = { A: 0, B: 0, C: 0 };
    for (let b = 1; b <= 6; b++) by[b] = 0; items.forEach(i => { by[i.bin] += i.kg; g[i.grade]++; });
    const cot = by[1] + by[2] + by[3] + by[4];
    return { kg, val, mix: kg * J.MIXED_PRICE, by, g, cot, co2: cot * J.CO2_PER_KG, water: cot * J.WATER_L_PER_KG, corr: items.filter(i => i.fixed).length, flags: items.filter(i => i.flag && !i.fixed).length };
  }
  function renderAll() {
    const t = tot();
    $('#kN').textContent = items.length; $('#kKg').textContent = fmt1(t.kg) + ' kg'; $('#kUp').textContent = '+' + tk(Math.max(0, t.val - t.mix)); $('#kCo').textContent = fmt1(t.co2) + ' kg';
    const mx = Math.max(.001, ...Object.values(t.by));
    $('#binBars').innerHTML = Object.keys(BINS).map(b => `<div class="bar" style="grid-template-columns:minmax(0,150px) minmax(0,1fr) 58px"><span><span class="tag" style="background:${BINS[b].c};color:${BINS[b].ink}">${b}</span> ${BINS[b].en}</span><span class="t"><i style="width:${t.by[b] / mx * 100}%;background:${BINS[b].c}"></i></span><span class="v">${fmt1(t.by[b])} kg</span></div>`).join('');
    $('#ledger').innerHTML = items.length ? items.slice().reverse().map(i => `<tr><td><img src="${i.th}" alt=""></td><td>${esc(FAB[i.f].en)}</td><td>${esc(i.cn)}</td><td>${i.grade}</td><td><span class="tag" style="background:${BINS[i.bin].c};color:${BINS[i.bin].ink}">${i.bin}</span></td><td class="r">${i.kg.toFixed(2)}</td><td class="r">${tk(i.v)}</td><td>${i.fixed ? '✎ worker' : i.flag ? '⚠ check' : '✓ AI'}</td></tr>`).join('') : '<tr><td colspan="8" class="small">No bundles yet. Scan scraps in the Scan station.</td></tr>';
    if (items.length) {
      const top = Object.keys(t.by).sort((a, b) => t.by[b] - t.by[a])[0], up = t.mix ? t.val / t.mix : 0;
      $('#sumBn').textContent = `আজ ${bnNum(items.length)}টি বান্ডিল বাছাই হয়েছে, মোট ${bnNum(fmt1(t.kg))} কেজি। সবচেয়ে বেশি এসেছে "${BINS[top].bn}" (${bnNum(fmt1(t.by[top]))} কেজি)। বাছাই করে বিক্রি করলে দাম প্রায় ${tk(t.val)}, মিশ্র বিক্রি করলে মাত্র ${tk(t.mix)}, অর্থাৎ ${bnNum(up.toFixed(1))} গুণ। ${bnNum(t.g.A)}টি বান্ডিল গ্রেড A।${t.flags ? ` ${bnNum(t.flags)}টি টুকরা নিজে যাচাই করতে হবে।` : ''}`;
      $('#sumEn').textContent = `Today ${items.length} bundles, ${fmt1(t.kg)} kg. Most: ${BINS[top].en}. Sorted ≈ ${tk(t.val)} vs ${tk(t.mix)} mixed (${up.toFixed(1)}×). ${t.g.A} grade A${t.flags ? `, ${t.flags} to check` : ''}.`;
    } else { $('#sumBn').textContent = 'এখনও কোনো ডেটা নেই। স্ক্যান স্টেশনে কয়েকটি টুকরা স্ক্যান করুন।'; $('#sumEn').textContent = ''; }
    const fn = J.FACTORS_SOURCED ? '' : '*CO₂ and water use placeholder factors until sourced figures are added. ';
    $('#factorNote').textContent = fn + 'Weights come from a simulated scale. Prices are indicative.';
    renderImpact();
  }
  $('#copySum').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#sumBn').textContent); toast('Summary copied'); } catch (e) { toast('Copy blocked here. Select the text instead.'); } });
  $('#clearBtn').addEventListener('click', () => { items = []; cur = null; save(); renderAll(); $('#passportBox').hidden = true; $('#res').hidden = true; $('#empty').hidden = false; pipe(0); blank(); toast('New batch started'); });

  // ---------- passport ----------
  let passUrl = '', lastPass = null;
  const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const batchId = () => 'PT-JA-' + localDay().replace(/-/g, '') + '-' + String(totals.n).padStart(4, '0');
  $('#issueBtn').addEventListener('click', () => {
    if (!items.length) { toast('Scan some scraps first'); return; }
    const t = tot(), byKg = {}; Object.keys(t.by).forEach(b => { if (t.by[b] > 0) byKg[b] = +t.by[b].toFixed(2); });
    const m = J.model;
    lastPass = { v: 1, id: batchId(), d: localDay(), src: 'Demo sorting station, Gazipur', n: items.length, kg: +t.kg.toFixed(2), bins: byKg, g: t.g, cot: t.kg ? Math.round(t.cot / t.kg * 100) : 0, co2: +t.co2.toFixed(1), w: Math.round(t.water), corr: t.corr, fl: t.flags, m: m.status === 'live' ? 'EfficientNetB0' : 'demo', acc: m.metrics ? m.metrics.test_accuracy : null, ph: J.FACTORS_SOURCED ? 0 : 1 };
    passUrl = new URL('passport.html', location.href.split('#')[0]).href + '?d=' + J.b64e(lastPass);
    $('#passportBox').hidden = false; $('#pId').textContent = lastPass.id;
    const rows = [['Date', new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })], ['Source', lastPass.src], ['Total weight', fmt1(t.kg) + ' kg'], ['Bundles', items.length], ['Likely cotton share', lastPass.cot + '%'], ['Grades', `A ${t.g.A} · B ${t.g.B} · C ${t.g.C}`], ['CO₂ avoided*', fmt1(t.co2) + ' kg'], ['Human corrections', t.corr], ['Sorting method', `Camera AI (${lastPass.m === 'demo' ? 'demo mode' : 'EfficientNetB0'}) + human check`]];
    $('#pDl').innerHTML = rows.map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join('');
    $('#pComp').innerHTML = Object.keys(byKg).map(b => bar(BINS[b].en, byKg[b] / t.kg, BINS[b].c)).join('');
    $('#pOpen').href = passUrl;
    $('#qr').innerHTML = ''; try { new QRCode($('#qr'), { text: passUrl, width: 220, height: 220, correctLevel: QRCode.CorrectLevel.L }); } catch (e) { $('#qr').textContent = 'QR library did not load.'; }
    $('#passportBox').scrollIntoView({ behavior: 'smooth' });
  });
  $('#pCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(passUrl); toast('Passport link copied'); } catch (e) { toast('Copy blocked here'); } });
  $('#pList').addEventListener('click', () => {
    if (!lastPass) return;
    const top = Object.keys(lastPass.bins).sort((a, b) => lastPass.bins[b] - lastPass.bins[a])[0], g = lastPass.g.A >= lastPass.g.B ? 'A' : 'B';
    myLots.unshift({ bin: +top, kg: lastPass.kg, grade: g, yard: 'Your yard (this demo)', pass: lastPass.id, url: passUrl }); myLots = myLots.slice(0, 6); save(); renderMarket();
    location.hash = 'market'; toast('Lot listed on the marketplace');
  });

  // ---------- marketplace ----------
  const TREND = { 1: 1.06, 2: .98, 3: 1.02, 4: 1.0, 5: .95, 6: .97 };
  const SAMPLE_LOTS = [
    { bin: 1, kg: 420, grade: 'A', yard: 'Sample yard, Ashulia', pass: 'sample' },
    { bin: 3, kg: 760, grade: 'A', yard: 'Sample yard, Narayanganj', pass: 'sample' },
    { bin: 2, kg: 530, grade: 'B', yard: 'Sample yard, Gazipur', pass: 'sample' },
    { bin: 4, kg: 300, grade: 'A', yard: 'Sample yard, Mirpur', pass: null },
    { bin: 5, kg: 210, grade: 'B', yard: 'Sample yard, Savar', pass: 'sample' }
  ];
  const suggest = l => BINS[l.bin].p * (l.grade === 'B' ? .85 : l.grade === 'C' ? J.MIXED_PRICE / BINS[l.bin].p : 1) * TREND[l.bin] * (l.pass ? 1.03 : 1);
  function renderMarket() {
    const lots = [...myLots.map(l => ({ ...l, mine: true })), ...SAMPLE_LOTS];
    $('#lots').innerHTML = lots.map(l => { const B = BINS[l.bin], p = suggest(l); return `<div class="box lot"${l.mine ? ' style="background:var(--butter)"' : ''}>
      <div class="hd"><div class="sw" style="background:${B.c}"></div><div><h3>${B.en}</h3><span class="small">${esc(l.yard)}</span></div></div>
      <div class="row"><span class="chip">${fmt1(l.kg)} kg</span><span class="chip">Grade ${l.grade}</span>${l.pass ? '<span class="chip ok">Passport ✓</span>' : '<span class="chip warn">No passport</span>'}${l.mine ? '<span class="chip dark">Your lot</span>' : ''}</div>
      <div><span class="small">AI suggested price</span><div class="pr">${tk(p)}/kg</div><span class="small">Lot value ≈ ${tk(p * l.kg)} · Jhut AI fee 2% = ${tk(p * l.kg * .02)}</span></div>
      <span class="small">Likely buyers: ${l.bin === 1 ? 'spinning mills, recyclers' : l.bin === 3 ? 'denim recyclers, upcyclers' : l.bin === 5 ? 'filling and non-woven makers' : 'recyclers, shoddy yarn mills'}</span>
      ${l.url ? `<a class="btn alt" href="${esc(l.url)}" target="_blank" rel="noopener">View passport</a>` : ''}</div>`; }).join('');
    $('#advice').textContent = 'AI advice for traders: white cotton prices are trending up (+6% in the sample signal), so hold Bin 1 stock for a week and sell denim now, while mixed ঝুট stays flat. In the product, this advice comes from real completed sales.';
  }
  function drawTrend() {
    const s = $('#trend'); if (!s || !s.clientWidth) return;
    const W = s.clientWidth, H = s.clientHeight, P = { l: 44, r: 16, t: 16, b: 30 };
    const white = [62, 63, 63, 65, 66, 66, 68, 69, 70, 71, 72, 73], mixed = [27, 27, 28, 28, 28, 27, 28, 29, 28, 29, 29, 29], mo = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
    const X = i => P.l + i * (W - P.l - P.r) / 11, Y = v => P.t + (80 - v) * (H - P.t - P.b) / 70;
    const line = (a, c) => `<polyline fill="none" stroke="#17150f" stroke-width="6" stroke-linejoin="round" points="${a.map((v, i) => X(i) + ',' + (Y(v) + 2)).join(' ')}"/><polyline fill="none" stroke="${c}" stroke-width="4" stroke-linejoin="round" points="${a.map((v, i) => X(i) + ',' + Y(v)).join(' ')}"/>`;
    let g = ''; [20, 40, 60, 80].forEach(v => g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e3d2b0" stroke-dasharray="4 4"/><text x="${P.l - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="#5f5a4d">৳${v}</text>`);
    mo.forEach((m, i) => { if (W > 420 || i % 2 === 0) g += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" font-size="12" fill="#5f5a4d">${m}</text>`; });
    s.innerHTML = g + line(white, '#f2a516') + line(mixed, '#9a6fb0') + `<text x="${X(11) - 4}" y="${Y(73) - 12}" text-anchor="end" font-size="13" font-weight="700">White cotton ৳73/kg</text><text x="${X(11) - 4}" y="${Y(29) - 12}" text-anchor="end" font-size="13" font-weight="700">Mixed ৳29/kg</text>`;
  }
  const ro = new ResizeObserver(drawTrend); ro.observe($('#trend'));

  // ---------- impact ----------
  const num = id => Math.max(0, parseFloat($(id).value) || 0);
  function renderImpact() {
    $('#iN').textContent = totals.n; $('#iKg').textContent = fmt1(totals.kg) + ' kg';
    $('#iCo').textContent = fmt1(totals.cot * J.CO2_PER_KG) + ' kg'; $('#iW').textContent = Math.round(totals.cot * J.WATER_L_PER_KG).toLocaleString('en-IN') + ' L';
    $('#factorChip').textContent = J.FACTORS_SOURCED ? 'Sourced climate factors' : '*Climate factors are placeholders until sourced';
    $('#factorChip').className = 'chip ' + (J.FACTORS_SOURCED ? 'ok' : 'warn');
    const kg = num('#yKg'), days = num('#yDays'), sh = Math.min(100, num('#yShare')) / 100, pr = num('#yPrice');
    const sortedKg = kg * days * sh, extra = sortedKg * Math.max(0, pr - J.MIXED_PRICE);
    $('#yInc').textContent = tk(extra); $('#yT').textContent = fmt1(sortedKg / 1000) + ' t';
    $('#yCo').textContent = fmt1(sortedKg * J.CO2_PER_KG / 1000) + ' t'; $('#yW').textContent = (sortedKg * J.WATER_L_PER_KG / 1e6).toFixed(1) + 'M L';
    const nat = 600000 * .10 * 1000 * Math.max(0, pr - J.MIXED_PRICE);
    $('#yScale').textContent = `At national scale: if just 10% of Bangladesh's ~600,000 t of ঝুট moved to sorted grades at this price, traders would earn about ${tk(nat / 1e7)} crore more a year.`;
  }
  ['#yKg', '#yDays', '#yShare', '#yPrice'].forEach(id => $(id).addEventListener('input', renderImpact));

  // ---------- business ROI ----------
  function renderRoi() {
    const kg = num('#rKg'), sh = Math.min(100, num('#rShare')) / 100, pr = num('#rPrice'), st = Math.max(1, Math.round(num('#rSt')));
    const day = kg * sh * Math.max(0, pr - J.MIXED_PRICE), month = day * 25, cost = 4000 * st;
    $('#rInc').textContent = tk(month); $('#rCost').textContent = tk(cost);
    $('#rRoi').textContent = cost ? (month / cost).toFixed(1) + '×' : '–';
    $('#rPay').textContent = day > 0 ? `The subscription is paid back in about ${Math.max(1, Math.ceil(cost / day))} working days each month.` : 'Enter a sorted price above ৳29/kg to see the return.';
  }
  ['#rKg', '#rShare', '#rPrice', '#rSt'].forEach(id => $(id).addEventListener('input', renderRoi));

  // ---------- model card ----------
  function renderModel() {
    const m = J.model, st = m.status === 'live' ? `Model: live (${m.kind === 'tfjs' ? 'TF.js' : 'LiteRT'})` : m.status === 'demo' ? (m.found ? 'Model: found, failed to load' : 'Model: demo mode') : 'Model: loading…';
    $('#modelChip').textContent = st; $('#modelChip').className = 'chip ' + (m.status === 'live' ? 'ok' : 'warn');
    $('#mcStatus').textContent = st; $('#mcStatus').className = $('#modelChip').className;
    const mt = m.metrics;
    if (!mt) {
      $('#metricsBox').innerHTML = `<h3 style="font-size:22px;margin-bottom:8px">Accuracy</h3><div class="big" style="font-size:40px">Training in progress</div><p class="small" style="margin-top:8px">The fabric model is being trained on Kaggle. Its test accuracy, per-class scores and confusion matrix appear here automatically once <code>model/metrics.json</code> is added.</p>`;
      $('#cmBox').innerHTML = `<h3 style="font-size:22px;margin-bottom:8px">Confusion matrix</h3><p class="small">Shows which fabrics the model mixes up, measured on test images it never saw during training.</p>`;
      return;
    }
    const L = mt.labels, pc = mt.per_class || {};
    $('#metricsBox').innerHTML = `<h3 style="font-size:22px;margin-bottom:8px">Accuracy on unseen test images</h3>
      <div class="row" style="gap:24px"><div><span class="small">Test accuracy</span><div class="big" style="font-size:48px">${(mt.test_accuracy * 100).toFixed(1)}%</div></div><div><span class="small">Macro F1</span><div class="big" style="font-size:32px">${(mt.macro_f1 * 100).toFixed(1)}%</div></div></div>
      <p class="small">${esc(mt.model)} · ${mt.split ? `train ${mt.split.train} / val ${mt.split.val} / test ${mt.split.test}` : ''} · ${mt.duplicates_removed ?? 0} duplicates removed · trained ${esc(mt.trained_on || '')}</p>
      <div class="scroll"><table><thead><tr><th>Class</th><th class="r">Precision</th><th class="r">Recall</th><th class="r">F1</th><th class="r">Test images</th></tr></thead><tbody>${L.map(l => { const r = pc[l] || {}; return `<tr><td>${esc(FAB[l] ? FAB[l].en : l)}</td><td class="r">${((r.precision || 0) * 100).toFixed(1)}%</td><td class="r">${((r.recall || 0) * 100).toFixed(1)}%</td><td class="r">${((r['f1-score'] || 0) * 100).toFixed(1)}%</td><td class="r">${r.support || 0}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="small" style="margin-top:10px"><b>Where it goes wrong:</b> most mistakes are other fabrics labelled RFD. RFD is the highest-value bin, so the colour check and the under-60% "check manually" rule both apply before a scrap is binned. Test images come from the same factory dataset; validation on real jhut-yard scraps is next.</p>`;
    const cm = mt.confusion_matrix, mx = Math.max(1, ...cm.flat()), n = L.length;
    let cells = `<div class="h"></div>` + L.map(l => `<div class="h">${esc((FAB[l] ? FAB[l].en : l).split(' ')[0])}</div>`).join('');
    cm.forEach((row, i) => { cells += `<div class="h" style="justify-content:end">${esc((FAB[L[i]] ? FAB[L[i]].en : L[i]).split(' ')[0])}</div>` + row.map((v, j) => { const a = v / mx; return `<div style="background:${i === j ? `rgba(19,137,92,${.15 + a * .85})` : v ? `rgba(208,86,59,${.2 + a * .8})` : 'var(--card)'};color:${a > .5 ? '#fff' : 'var(--ink)'};border:2px solid var(--ink)">${v}</div>`; }).join(''); });
    $('#cmBox').innerHTML = `<h3 style="font-size:22px;margin-bottom:8px">Confusion matrix</h3><p class="small">Rows: true fabric. Columns: what the model said. Green diagonal = correct.</p><div class="scroll"><div class="cm" style="grid-template-columns:minmax(64px,auto) repeat(${n},minmax(44px,1fr));min-width:${80 + n * 48}px">${cells}</div></div>`;
  }
  document.addEventListener('jhut:model', () => { renderModel(); renderAll(); });

  // ---------- start ----------
  blank(); go(); renderAll(); renderMarket(); renderRoi(); renderModel();
  J.model.load();
})(window.J);

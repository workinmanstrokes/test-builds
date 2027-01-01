/* Card PreGrade UI. All image analysis runs on-device in js/worker.js (GradeCore). */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), qs = (s, r = document) => r.querySelector(s), qsa = (s, r = document) => [...r.querySelectorAll(s)];
  const MAXDIM = 4096, HKEY = 'cpg.history.v1';
  const worker = new Worker('js/worker.js'); let seq = 0; const pending = new Map();
  worker.onmessage = e => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.ok ? p.res(e.data) : p.rej(new Error(e.data.error)); };
  const call = (op, img, quad) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); const buf = img.d.buffer.slice(0); worker.postMessage({ id, op, img: { w: img.w, h: img.h, buf }, quad }, [buf]); });
  const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600); };
  const track = (n, p) => { try { window.TM && TM.event(n, p); } catch (e) {} };

  // ---------- navigation ----------
  let cur = 'home'; const stack = [];
  function show(id, push = true) { if (id === cur) return; if (push) { stack.push(cur); history.pushState({ s: id }, ''); } qsa('.screen').forEach(s => s.classList.toggle('active', s.id === id)); const prev = cur; cur = id; onLeave(prev); onEnter(id); }
  window.addEventListener('popstate', () => { if ($('sheet').classList.contains('open')) { closeSheet(); history.pushState({}, ''); return; } const to = stack.pop() || 'home'; show(to === 'working' ? 'home' : to, false); });
  function home() { stack.length = 0; show('home', false); history.pushState({ s: 'home' }, ''); }
  qsa('[data-back]').forEach(b => b.onclick = () => history.back()); qsa('[data-home]').forEach(b => b.onclick = home);
  function onEnter(id) { if (id === 'camera') { startCam(); if (!guideSeen()) openGuide(); } if (id === 'home') renderHistory(); }
  function onLeave(id) { if (id === 'camera') stopCam(); }

  // ---------- first-time shoot guide ----------
  const guideSeen = () => { try { return !!localStorage.getItem(Audit.SHOOT_GUIDE_KEY); } catch { return true; } };
  const GUIDE_ART = {
    dark: '<svg viewBox="0 0 48 48"><rect x="4" y="8" width="40" height="32" rx="6" fill="#05070b" stroke="currentColor"/><rect x="17" y="13" width="14" height="20" rx="2.5" fill="rgba(34,211,238,.16)" stroke="#22d3ee"/></svg>',
    fill: '<svg viewBox="0 0 48 48"><path d="M10 16v-6h6M32 10h6v6M38 32v6h-6M16 38h-6v-6" stroke="#fff"/><rect x="15" y="13" width="18" height="22" rx="2.5" fill="rgba(167,139,250,.18)" stroke="#a78bfa"/></svg>',
    glare: '<svg viewBox="0 0 48 48"><rect x="15" y="12" width="18" height="24" rx="2.5" fill="rgba(245,199,107,.14)" stroke="#f5c76b"/><circle cx="36" cy="10" r="4" stroke="currentColor"/><path d="M8 40 40 8" stroke="#f87171"/></svg>',
  };
  function openGuide() {
    $('sgSteps').innerHTML = Audit.SHOOT_GUIDE.map((g, i) => `<li><span class="sg-art">${GUIDE_ART[g.key] || ''}</span><div><b><em>${i + 1}</em>${g.title}</b><p>${g.body}</p></div></li>`).join('');
    $('shootGuide').hidden = false; requestAnimationFrame(() => $('shootGuide').classList.add('open')); track('shoot_guide', {});
  }
  function closeGuide() { try { localStorage.setItem(Audit.SHOOT_GUIDE_KEY, '1'); } catch {} $('shootGuide').classList.remove('open'); setTimeout(() => { $('shootGuide').hidden = true; }, 220); }
  $('guideBtn').onclick = openGuide; $('sgDone').onclick = closeGuide;

  // ---------- state ----------
  const S = { side: 'front', photo: {}, res: {}, card: {}, viewSide: 'front', layers: { centering: 1, print: 1, scratch: 1, edges: 1 }, tok: 0, ident: null };
  function newScan() { S.side = 'front'; S.photo = {}; S.res = {}; S.card = {}; S.viewSide = 'front'; S.tok = Date.now(); S.ident = null; }

  // ---------- image input ----------
  function canvasFrom(src, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0, w, h); return c; }
  function imgData(c) { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height); return { w: c.width, h: c.height, d: d.data }; }
  async function fromFile(file) {
    let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }); }
    const k = Math.min(1, MAXDIM / Math.max(bmp.width, bmp.height)); return canvasFrom(bmp, Math.round(bmp.width * k), Math.round(bmp.height * k));
  }
  async function takePhoto(canvas) {
    const img = imgData(canvas); S.photo[S.side] = { canvas, img };
    let det; try { det = (await call('detect', img)).res; } catch (e) { det = { quad: [[0, 0], [img.w, 0], [img.w, img.h], [0, img.h]], found: false, confidence: 0 }; }
    const retake = GradeCore.detectRetake(det, img);
    // No edges found: start the corners on the whole photo, never on a
    // guessed box that would cut off a card filling the frame.
    if (!det.found) det.quad = CamLens.fullQuad(img.w, img.h);
    // Blur gate: measure sharpness on the card region (same Laplacian metric
    // and threshold grade-core uses to call a photo soft). A soft shot is
    // sent back for a retake instead of being silently graded — the old flow
    // only mentioned softness in the result notes, after the whole analysis
    // had already run on a blurry photo. The camera path reopens the camera;
    // a gallery pick just toasts. Skipped for tiny images (below 800px the
    // metric is meaningless and the photo is a thumbnail, not a scan).
    if (Math.max(img.w, img.h) >= 800) {
      const xs = det.quad.map(p => p[0]), ys = det.quad.map(p => p[1]);
      const sharp = CamLens.laplacianSharp(img, { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
      if (sharp < CamLens.BLURRY_SHARP) {
        delete S.photo[S.side];
        toast('That photo came out blurry — hold the phone steady and take it again.');
        if (cur === 'camera') startCam();
        return;
      }
    }
    S.photo[S.side].det = det; S.photo[S.side].retake = retake; S.photo[S.side].quad = det.quad.map(p => p.slice());
    if (retake) track('retake_shown', { problem: retake.problem, side: S.side });
    // The corner screen only shows when the edges are not certain.
    if (CamLens.needsCornerCheck(det, retake)) openAdjust(); else analyze();
  }
  const onFile = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (cur === 'home') newScan(); try { await takePhoto(await fromFile(f)); } catch (err) { toast('Could not open that photo.'); } };
  $('fileIn').onchange = onFile; $('fileIn2').onchange = onFile;
  $('scanBtn').onclick = () => { newScan(); show('camera'); };

  // ---------- camera ----------
  // The S25 Ultra preview was zoomed in for two stacked reasons: getUserMedia asked
  // for 3840×2160, so Chrome crop-and-scaled the 4:3 main sensor to 16:9, and
  // object-fit:cover then cropped that again to fill the tall screen. The logical
  // rear camera also defaults toward ultrawide or a digital crop unless zoom is
  // pinned at 1 (the main lens — the sharp one for a card held close).
  let stream = null, liveTimer = null, liveBusy = false, lastLock = 0, liveQuad = null, liveK = 1;
  let zoomCap = null, baseZoom = 1, zoomNow = 1, zoomTimer = 0, zoomHide = 0;
  const pointers = new Map();
  function videoConstraints(deviceId) {
    const video = { width: { ideal: 4000 }, height: { ideal: 3000 }, aspectRatio: { ideal: 4 / 3 }, resizeMode: 'none' };
    if (deviceId) video.deviceId = { exact: deviceId };
    else video.facingMode = { ideal: 'environment' };
    return { audio: false, video };
  }
  async function openVideo(deviceId) {
    try { return await navigator.mediaDevices.getUserMedia(videoConstraints(deviceId)); }
    catch (e) {
      const video = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } };
      video.width = { ideal: 1920 }; video.height = { ideal: 1440 };
      return navigator.mediaDevices.getUserMedia({ audio: false, video });
    }
  }
  function capsOf(track) {
    let caps = {}, st = {};
    try { caps = track.getCapabilities ? track.getCapabilities() : {}; } catch (e) {}
    try { st = track.getSettings ? track.getSettings() : {}; } catch (e) {}
    return {
      deviceId: st.deviceId, label: track.label || '', facing: st.facingMode,
      zoomMin: caps.zoom && caps.zoom.min, zoomMax: caps.zoom && caps.zoom.max, zoomStep: caps.zoom && caps.zoom.step,
      width: (caps.width && caps.width.max) || st.width, height: (caps.height && caps.height.max) || st.height,
      caps,
    };
  }
  async function openRear() {
    const stream0 = await openVideo(null);
    const info = capsOf(stream0.getVideoTracks()[0]);
    const opened = [{ ...info, stream: stream0 }];
    const rank0 = CamLens.rankCamera(info);
    // A logical camera already at 1× is the S25 Ultra main lens. A fixed "1×"
    // camera may be the ultrawide, so keep looking for the logical one.
    if (!rank0 || rank0.kind === 'fixed' || rank0.kind === 'rear') {
      let devices = [];
      try { devices = await navigator.mediaDevices.enumerateDevices(); } catch (e) {}
      for (const d of devices) {
        if (d.kind !== 'videoinput' || d.deviceId === info.deviceId) continue;
        if (CamLens.facingOf({ label: d.label }) === 'user') continue;
        try {
          const s2 = await openVideo(d.deviceId);
          opened.push({ ...capsOf(s2.getVideoTracks()[0]), label: s2.getVideoTracks()[0].label || d.label, stream: s2 });
        } catch (e) {}
      }
    }
    const pick = CamLens.chooseCamera(opened) || { cam: opened[0], zoom: CamLens.naturalZoom(opened[0].caps && opened[0].caps.zoom) };
    const chosen = opened.find(o => o.deviceId && o.deviceId === pick.cam.deviceId) || opened[0];
    for (const o of opened) if (o.stream !== chosen.stream) o.stream.getTracks().forEach(t => t.stop());
    const track = chosen.stream.getVideoTracks()[0];
    const caps = chosen.caps || {};
    const z = pick.zoom != null ? pick.zoom : CamLens.naturalZoom(caps.zoom);
    if (z != null && caps.zoom) {
      try { await track.applyConstraints({ advanced: [{ zoom: z }] }); } catch (e) {}
    }
    try {
      const modes = caps.focusMode || [];
      if (modes.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
      else if (modes.includes('manual') && caps.focusDistance) {
        const fd = caps.focusDistance, close = Math.min(fd.max, Math.max(fd.min, 5));
        await track.applyConstraints({ advanced: [{ focusMode: 'manual', focusDistance: close }] });
      }
    } catch (e) {}
    return { stream: chosen.stream, track, caps, baseZoom: z != null ? z : 1 };
  }
  function frameMap(v) {
    const el = $('camera');
    return CamLens.containMap(v.videoWidth, v.videoHeight, el.clientWidth, el.clientHeight);
  }
  function showZoom(rel) {
    const el = $('zoomReadout');
    const n = Math.round(rel * 10) / 10;
    el.textContent = (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1)) + '×';
    el.classList.add('show');
    clearTimeout(zoomHide); zoomHide = setTimeout(() => el.classList.remove('show'), 700);
    qsa('#zoomPresets button').forEach(b => b.classList.toggle('on', Math.abs(rel - Number(b.dataset.z)) < 0.15));
  }
  function setZoom(z) {
    if (!zoomCap) return;
    z = CamLens.clampZoom(z, zoomCap);
    if (z == null) return;
    zoomNow = z;
    showZoom(baseZoom ? z / baseZoom : z);
    clearTimeout(zoomTimer);
    zoomTimer = setTimeout(() => {
      const track = stream && stream.getVideoTracks()[0];
      if (track) track.applyConstraints({ advanced: [{ zoom: zoomNow }] }).catch(() => {});
    }, 40);
  }
  async function tapFocus(clientX, clientY) {
    const v = $('video'), track = stream && stream.getVideoTracks()[0];
    if (!track || !v.videoWidth) return;
    const r = $('camera').getBoundingClientRect(), m = frameMap(v);
    const nx = (clientX - r.left - m.ox) / (v.videoWidth * m.k), ny = (clientY - r.top - m.oy) / (v.videoHeight * m.k);
    if (nx < 0 || ny < 0 || nx > 1 || ny > 1) return;
    const ring = $('focusRing');
    ring.style.left = (clientX - r.left) + 'px'; ring.style.top = (clientY - r.top) + 'px';
    ring.classList.remove('show'); void ring.offsetWidth; ring.classList.add('show');
    let caps = {};
    try { caps = track.getCapabilities ? track.getCapabilities() : {}; } catch (e) {}
    const set = {};
    if (caps.pointsOfInterest) set.pointsOfInterest = [{ x: nx, y: ny }];
    const modes = caps.focusMode || [];
    if (modes.includes('single-shot')) set.focusMode = 'single-shot';
    else if (modes.includes('manual') && caps.focusDistance) {
      set.focusMode = 'manual';
      set.focusDistance = Math.min(caps.focusDistance.max, Math.max(caps.focusDistance.min, 6));
    }
    if (!Object.keys(set).length) return;
    try { await track.applyConstraints({ advanced: [set] }); } catch (e) { return; }
    if (modes.includes('continuous') && set.focusMode && set.focusMode !== 'continuous') {
      clearTimeout(tapFocus._t);
      tapFocus._t = setTimeout(() => { const t = stream && stream.getVideoTracks()[0]; if (t) t.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); }, 900);
    }
  }
  // Focus before the shutter fires, then wait for the lens to settle.
  // The old shutter grabbed the instant it was tapped: continuous AF was
  // still hunting from the hand movement, and the tap itself jolts the
  // phone — so the photo came out blurry even on a sharp lens. Single-shot
  // focuses on the card (frame centre, where the card fills the frame);
  // continuous-only cameras just get the settle wait. Everything is
  // best-effort: if the camera refuses, capture still goes ahead.
  async function focusAndSettle() {
    const track = stream && stream.getVideoTracks()[0];
    if (!track) return;
    let caps = {};
    try { caps = track.getCapabilities ? track.getCapabilities() : {}; } catch (e) {}
    const modes = caps.focusMode || [];
    const wait = CamLens.focusSettleMs(modes);
    if (modes.includes('single-shot')) {
      const set = { focusMode: 'single-shot' };
      if (caps.pointsOfInterest) set.pointsOfInterest = [{ x: 0.5, y: 0.5 }];
      try { await track.applyConstraints({ advanced: [set] }); } catch (e) {}
    }
    if (wait) await new Promise(r => setTimeout(r, wait));
  }
  async function restoreContinuousFocus() {
    const track = stream && stream.getVideoTracks()[0];
    if (!track) return;
    let caps = {};
    try { caps = track.getCapabilities ? track.getCapabilities() : {}; } catch (e) {}
    if ((caps.focusMode || []).includes('continuous')) {
      try { await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) {}
    }
  }
  function drawCamLoupe(v) {
    const el = $('camLoupe');
    if (!liveQuad) { el.hidden = true; return; }
    el.hidden = false;
    const which = Math.floor(Date.now() / 1200) % 4, [x, y] = liveQuad[which];
    const c = qs('canvas', el), ctx = c.getContext('2d'), z = 64;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(v, x / liveK - z / 2, y / liveK - z / 2, z, z, 0, 0, c.width, c.height);
    ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 2;
    ctx.beginPath(); const mid = c.width / 2; ctx.moveTo(mid, mid - 16); ctx.lineTo(mid, mid + 16); ctx.moveTo(mid - 16, mid); ctx.lineTo(mid + 16, mid); ctx.stroke();
    qs('small', el).textContent = ['Top left', 'Top right', 'Bottom right', 'Bottom left'][which];
  }
  async function startCam() {
    $('camSide').textContent = S.side === 'front' ? 'Front of card' : 'Back of card';
    $('skipBack').hidden = S.side !== 'back'; $('camSpacer').hidden = S.side === 'back';
    $('camStatus').textContent = 'Opening the main lens…'; $('camStatus').classList.remove('ok'); $('guide').classList.remove('lock');
    $('camLoupe').hidden = true; liveQuad = null; $('zoomPresets').hidden = true;
    try {
      const opened = await openRear();
      stream = opened.stream; baseZoom = opened.baseZoom || 1; zoomNow = baseZoom;
      zoomCap = opened.caps.zoom || null;
      const canIn = !!(zoomCap && zoomCap.max > baseZoom * 1.15), canOut = CamLens.canZoomOut(zoomCap, baseZoom);
      $('zoomPresets').hidden = !(canIn || canOut);
      const outBtn = $('zoomPresets').querySelector('[data-z="0.6"]'); if (outBtn) outBtn.hidden = !canOut;
      showZoom(1);
      $('zoomReadout').classList.remove('show');
      $('camHint').textContent = canIn ? 'Main lens · 1× · pinch or tap 2× · hold steady, then shoot' : 'Main lens · hold steady, then shoot — it focuses first';
      const v = $('video'); v.srcObject = stream; await v.play().catch(() => {});
      liveTimer = setInterval(liveDetect, 450);
    } catch (err) { $('camStatus').textContent = 'Camera unavailable. Use a gallery photo instead.'; $('camHint').textContent = 'Out of the sleeve and toploader'; }
  }
  function stopCam() {
    clearInterval(liveTimer); liveTimer = null; clearTimeout(zoomTimer); clearTimeout(tapFocus._t);
    if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; liveQuad = null;
    const c = $('live'); const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
    $('camLoupe').hidden = true; pointers.clear();
  }
  async function liveDetect() {
    const v = $('video'); if (liveBusy || !v.videoWidth) return; liveBusy = true;
    try {
      const long = 640, k = long / Math.max(v.videoWidth, v.videoHeight), c = canvasFrom(v, Math.round(v.videoWidth * k), Math.round(v.videoHeight * k));
      const det = (await call('detect', imgData(c))).res, lc = $('live'), ctx = lc.getContext('2d');
      lc.width = lc.clientWidth * devicePixelRatio; lc.height = lc.clientHeight * devicePixelRatio; ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      if (det.found && det.confidence > 0.55) {
        liveQuad = det.quad; liveK = k;
        const m = frameMap(v), pts = det.quad.map(([x, y]) => [x / k * m.k + m.ox, y / k * m.k + m.oy]);
        ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); ctx.fillStyle = 'rgba(52,211,153,.12)'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#34d399'; ctx.shadowColor = '#34d399'; ctx.shadowBlur = 10; ctx.stroke();
        $('camStatus').textContent = 'Card found · hold steady'; $('camStatus').classList.add('ok'); $('guide').classList.add('lock'); lastLock = Date.now();
        drawCamLoupe(v);
      } else if (Date.now() - lastLock > 900) {
        liveQuad = null; $('camLoupe').hidden = true;
        $('camStatus').textContent = 'Fit the card in the frame'; $('camStatus').classList.remove('ok'); $('guide').classList.remove('lock');
      } else if (liveQuad) drawCamLoupe(v);
    } catch (e) {} finally { liveBusy = false; }
  }
  async function bitmapFromBlob(blob) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
    catch (e) { return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); }); }
  }
  async function grabStill() {
    const v = $('video'), track = stream && stream.getVideoTracks()[0];
    if (track && typeof ImageCapture === 'function') {
      try {
        const blob = await new ImageCapture(track).takePhoto();
        const bmp = await bitmapFromBlob(blob);
        // Keep the sharper still only when it has the camera screen's shape;
        // a different shape means a different crop than the user framed.
        if (CamLens.sameShape({ w: bmp.width, h: bmp.height }, { w: v.videoWidth, h: v.videoHeight })) {
          const k = Math.min(1, MAXDIM / Math.max(bmp.width, bmp.height));
          const c = canvasFrom(bmp, Math.round(bmp.width * k), Math.round(bmp.height * k));
          if (bmp.close) bmp.close();
          return c;
        }
        if (bmp.close) bmp.close();
      } catch (e) {}
    }
    if (!v.videoWidth) return null;
    const k = Math.min(1, MAXDIM / Math.max(v.videoWidth, v.videoHeight));
    return canvasFrom(v, Math.round(v.videoWidth * k), Math.round(v.videoHeight * k));
  }
  $('shutter').onclick = async () => {
    const v = $('video'); if (!v.videoWidth || $('shutter').disabled) return;
    $('shutter').disabled = true;
    $('camStatus').textContent = 'Focusing — hold still…'; $('camStatus').classList.remove('ok');
    try {
      await focusAndSettle();
      const c = await grabStill(); if (!c) return;
      stopCam(); await takePhoto(c);
    }
    catch (e) { toast('Could not capture that photo.'); $('camStatus').textContent = liveQuad ? 'Card found · hold steady' : 'Fit the card in the frame'; }
    finally { restoreContinuousFocus().catch(() => {}); $('shutter').disabled = false; }
  };
  $('skipBack').onclick = () => showResults();
  qsa('#zoomPresets button').forEach(b => b.onclick = () => { const z = CamLens.presetZoom(baseZoom, Number(b.dataset.z), zoomCap); if (z != null) setZoom(z); });
  const touch = $('camTouch');
  touch.addEventListener('pointerdown', e => {
    touch.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    if (pointers.size === 2 && zoomCap) {
      const [a, b] = [...pointers.values()];
      touch._pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: zoomNow };
    }
  });
  touch.addEventListener('pointermove', e => {
    const p = pointers.get(e.pointerId); if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size >= 2 && touch._pinch && zoomCap) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      setZoom(touch._pinch.zoom * (dist / touch._pinch.dist));
    }
  });
  touch.addEventListener('pointerup', e => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) { if (touch._pinch) touch._pinched = true; touch._pinch = null; }
    if (p && pointers.size === 0) {
      if (touch._pinched) touch._pinched = false;
      else if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 14) tapFocus(e.clientX, e.clientY);
    }
  });
  touch.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); if (pointers.size < 2) touch._pinch = null; });

  // ---------- adjust corners ----------
  let adj = null;
  function openAdjust() {
    $('adjTitle').textContent = S.side === 'front' ? 'Front' : 'Back';
    const P = S.photo[S.side], det = P.det, rt = P.retake, el = $('adjRetake');
    $('adjSub').textContent = det.found && !rt ? 'Edges found. Fine-tune the corners if needed' : 'Drag the corners onto the card\'s cut edge';
    el.hidden = !rt;
    el.innerHTML = rt ? `<span class="rc-ic"><svg viewBox="0 0 24 24"><path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.2M12 17v.01"/></svg></span><div class="rc-body"><b>${esc(rt.message)}</b><p>${esc(rt.fix)}</p><div class="rc-actions"><button class="btn primary sm" id="rcRetake" type="button">Retake photo</button><small>or drag the corners to fix it</small></div></div>` : '';
    if (rt) $('rcRetake').onclick = () => $('retake').onclick();
    show('adjust'); requestAnimationFrame(layoutAdjust);
  }
  function layoutAdjust() {
    const P = S.photo[S.side], wrap = $('adjWrap'), c = $('adjCanvas'), W = wrap.clientWidth, H = wrap.clientHeight, k = Math.min(W / P.img.w, H / P.img.h);
    c.width = Math.round(P.img.w * k * devicePixelRatio); c.height = Math.round(P.img.h * k * devicePixelRatio); c.style.width = P.img.w * k + 'px'; c.style.height = P.img.h * k + 'px';
    adj = { k, ox: (W - P.img.w * k) / 2, oy: (H - P.img.h * k) / 2 }; c.style.left = adj.ox + 'px'; c.style.top = adj.oy + 'px'; drawAdjust();
    const hs = $('handles'); hs.innerHTML = '';
    P.quad.forEach((p, i) => { const h = document.createElement('div'); h.className = 'handle'; hs.appendChild(h); placeHandle(h, p);
      h.onpointerdown = ev => { h.setPointerCapture(ev.pointerId); $('loupe').style.display = 'block'; };
      h.onpointermove = ev => { if (!h.hasPointerCapture(ev.pointerId)) return; const r = wrap.getBoundingClientRect(); const x = (ev.clientX - r.left - adj.ox) / adj.k, y = (ev.clientY - r.top - adj.oy - 0) / adj.k;
        P.quad[i] = [Math.max(0, Math.min(P.img.w, x)), Math.max(0, Math.min(P.img.h, y))]; P.moved = true; placeHandle(h, P.quad[i]); drawAdjust(); loupe(P.quad[i], ev.clientX - r.left, ev.clientY - r.top); };
      h.onpointerup = () => { $('loupe').style.display = 'none'; }; });
  }
  function placeHandle(h, [x, y]) { h.style.left = adj.ox + x * adj.k + 'px'; h.style.top = adj.oy + y * adj.k + 'px'; }
  function drawAdjust() {
    const P = S.photo[S.side], c = $('adjCanvas'), ctx = c.getContext('2d'), s = adj.k * devicePixelRatio;
    ctx.drawImage(P.canvas, 0, 0, c.width, c.height); ctx.save(); ctx.fillStyle = 'rgba(4,6,10,.55)'; ctx.beginPath(); ctx.rect(0, 0, c.width, c.height);
    P.quad.forEach((p, i) => i ? ctx.lineTo(p[0] * s, p[1] * s) : ctx.moveTo(p[0] * s, p[1] * s)); ctx.closePath(); ctx.fill('evenodd');
    ctx.beginPath(); P.quad.forEach((p, i) => i ? ctx.lineTo(p[0] * s, p[1] * s) : ctx.moveTo(p[0] * s, p[1] * s)); ctx.closePath(); ctx.lineWidth = 2 * devicePixelRatio; ctx.strokeStyle = '#22d3ee'; ctx.shadowColor = '#22d3ee'; ctx.shadowBlur = 10; ctx.stroke(); ctx.restore();
  }
  function loupe([x, y], cx, cy) { const l = $('loupe'), c = qs('canvas', l), ctx = c.getContext('2d'), P = S.photo[S.side], z = 40; ctx.imageSmoothingEnabled = false; ctx.drawImage(P.canvas, x - z / 2, y - z / 2, z, z, 0, 0, 132, 132); ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(66, 50); ctx.lineTo(66, 82); ctx.moveTo(50, 66); ctx.lineTo(82, 66); ctx.stroke(); l.style.left = Math.max(0, cx - 66) + 'px'; l.style.top = Math.max(0, cy - 190) + 'px'; }
  window.addEventListener('resize', () => cur === 'adjust' && layoutAdjust());
  $('retake').onclick = () => { stack.pop(); history.back(); };
  $('useCorners').onclick = () => analyze();

  // ---------- analyze ----------
  async function analyze() {
    const P = S.photo[S.side]; show('working');
    const thumb = $('workThumb'); thumb.width = 250; thumb.height = 350; const tctx = thumb.getContext('2d'); tctx.fillStyle = '#000'; tctx.fillRect(0, 0, 250, 350);
    const k = Math.max(250 / P.img.w, 350 / P.img.h); tctx.drawImage(P.canvas, (250 - P.img.w * k) / 2, (350 - P.img.h * k) / 2, P.img.w * k, P.img.h * k);
    const steps = qsa('#steps li'); steps.forEach(s => s.className = ''); let si = 0; steps[0].className = 'on';
    const tick = setInterval(() => { if (si < steps.length - 1) { steps[si].className = 'done'; steps[++si].className = 'on'; } }, 380);
    try {
      const t0 = performance.now(), out = await call('analyze', P.img, P.quad); const r = out.res;
      if (!P.moved) r.detect = P.det; // keep auto-detect confidence when corners weren't touched
      const cd = new ImageData(new Uint8ClampedArray(out.card.buf), out.card.w, out.card.h), cc = document.createElement('canvas'); cc.width = cd.width; cc.height = cd.height; cc.getContext('2d').putImageData(cd, 0, 0);
      S.res[S.side] = r; S.card[S.side] = cc;
      const wait = Math.max(0, 1500 - (performance.now() - t0)); await new Promise(r => setTimeout(r, wait));
      clearInterval(tick); steps.forEach(s => s.className = 'done');
      track('side_analyzed', { side: S.side, ms: Math.round(performance.now() - t0) });
      if (S.side === 'front') { startIdentify(); stack.length = 0; show('askBack', false); history.pushState({}, ''); }
      else { startIdentify(); showResults(); }
    } catch (err) { clearInterval(tick); console.error(err); toast('Analysis failed. Try another photo.'); home(); }
  }
  $('scanBackBtn').onclick = () => { S.side = 'back'; show('camera'); };
  $('skipBackBtn').onclick = () => showResults();

  // ---------- results ----------
  const fmt = a => `${Math.round(a[0])}/${Math.round(a[1])}`;
  let current = null; // {res:{front,back}, card:{front,back}, grade, t}
  function showResults() {
    const g = GradeCore.grade(S.res.front, S.res.back || null);
    const shotOf = side => S.photo[side] && S.res[side] ? { canvas: S.photo[side].canvas, quad: S.res[side].quad } : null;
    current = { res: { front: S.res.front, back: S.res.back || null }, card: { front: S.card.front, back: S.card.back || null }, grade: g, t: Date.now(), scale: 1, tok: S.tok, ident: S.ident || { status: 'loading', step: 'Reading the card text' }, shot: { front: shotOf('front'), back: shotOf('back') } };
    saveHistory(current); track('scan_complete', { range: g.range.join('-'), back: !!S.res.back });
    stack.length = 0; show('result', false); history.pushState({}, ''); renderResult();
  }
  function renderHolder() {
    const el = $('holderBanner'); if (!el || !current) return;
    const holder = (current.res.front && current.res.front.holder) || (current.res.back && current.res.back.holder);
    if (!holder) { el.hidden = true; el.innerHTML = ''; return; }
    const caseLike = holder.kind !== 'sleeve';
    el.hidden = false;
    el.innerHTML = `<b>${caseLike ? 'This card is in a case' : 'A sleeve is covering the card'}</b><p>${caseLike ? 'The plastic edge and glare were not graded as wear. Centering uses the card inside the case, but edges and corners need the card itself.' : 'Edges and corners read through a sleeve are not reliable.'} Slide it out, lay it on a dark matte surface, and take the photo again.</p><button class="btn primary" id="retakeCase" type="button">Rescan without the case</button>`;
    $('retakeCase').onclick = () => { S.side = 'front'; show('camera'); };
  }
  function renderResult() {
    const { grade: g, res } = current; $('resDate').textContent = new Date(current.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    $('gradeRange').textContent = `${g.range[0]}–${g.range[1]}`; $('gradeConf').textContent = `${g.label} confidence`;
    renderHolder();
    const arc = $('gaugeArc'), L = 2 * Math.PI * 52; arc.style.strokeDasharray = L; arc.style.strokeDashoffset = L; requestAnimationFrame(() => requestAnimationFrame(() => arc.style.strokeDashoffset = L * (1 - g.est / 10)));
    const bt = qs('[data-side="back"]', $('sideTabs')); bt.disabled = !res.back; S.viewSide = 'front'; qsa('#sideTabs button').forEach(b => b.classList.toggle('on', b.dataset.side === 'front'));
    renderSubs(); renderCap(); renderSide(); renderMV(); renderDecision(); $('resScroll').scrollTop = 0;
  }
  qsa('#sideTabs button').forEach(b => b.onclick = () => { if (b.disabled) return; S.viewSide = b.dataset.side; qsa('#sideTabs button').forEach(x => x.classList.toggle('on', x === b)); renderSide(); });
  qsa('#toggles button').forEach(b => b.onclick = () => { const l = b.dataset.l; S.layers[l] = !S.layers[l]; b.classList.toggle('on', !!S.layers[l]); drawOverlay(); });
  function subCard(name, v, body, na) { return `<div class="sub ${v === null ? 'na' : ''}"><div class="hd"><span>${name}</span><b>${v === null ? 'n/a' : v}</b></div><div class="bar"><i style="width:${v === null ? 0 : v * 10}%"></i></div>${v === null ? `<p>${na}</p>` : body}</div>`; }
  function renderSubs() {
    const { grade: g, res } = current, f = res.front, b = res.back, sides = [f, b].filter(Boolean);
    const cent = s => s && s.centering.ok ? `<div class="ratio"><div><small>${s === f ? 'Front' : 'Back'} L/R</small><b>${fmt(s.centering.lr)}</b></div><div><small>T/B</small><b>${fmt(s.centering.tb)}</b></div></div>` : '';
    const nl = sides.reduce((a, s) => a + s.printLines.length, 0), ns = sides.reduce((a, s) => a + s.scratches.length, 0);
    const ef = sides.map(s => s.edges.frac).filter(v => v !== null && v !== undefined), worstEdge = ef.length ? Math.max(...ef) : null;
    const cs = sides.flatMap(s => s.corners.filter(c => c.measurable)), worstC = cs.length ? cs.reduce((a, c) => c.wear > a.wear ? c : a) : null;
    $('subs').innerHTML =
      subCard('Centering', g.subs.centering, cent(f) + cent(b), g.why.centering || 'No even inner frame to measure (full-art or borderless).') +
      subCard('Corners', g.subs.corners, `<p>${esc(g.why.corners || (worstC && worstC.wear > 0.15 ? `Most wear: ${worstC.name.replace('-', ' ')}` : 'All four look sharp'))}</p>`, g.why.corners || 'Corners could not be read from this photo.') +
      subCard('Edges', g.subs.edges, `<p>${esc(g.why.edges || (worstEdge === null ? '' : worstEdge < 0.006 ? 'No whitening or chipping found' : `Wear along ${(worstEdge * 100).toFixed(1)}% of the worst edge`))}</p>`, g.why.edges || 'Edges blend into the background. Use a contrasting surface.') +
      subCard('Surface', g.subs.surface, `<p>${nl} print line${nl === 1 ? '' : 's'} · ${ns} scratch${ns === 1 ? '' : 'es'}</p>`, '');
  }
  // What sets the grade: the capping subgrade, why, what would raise it, and why confidence isn't High.
  const CAP_IC = { ok: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>', warn: '<svg viewBox="0 0 24 24"><path d="M12 3v10M12 17.5v.01"/><circle cx="12" cy="12" r="10" stroke-opacity=".35"/></svg>', info: '<svg viewBox="0 0 24 24"><path d="M4 18h16M7 14l3-3 3 2 4-5"/></svg>' };
  const SUB_KEYS = ['centering', 'corners', 'edges', 'surface'];
  function renderCap() {
    const el = $('capPanel'), { grade: g, res } = current, l = window.Audit && Audit.limiter(g, res.front, res.back);
    if (!l) { el.hidden = true; el.innerHTML = ''; return; }
    const reasons = g.label === 'High' ? [] : Audit.confidenceReasons(g, res.front, res.back);
    const tone = l.allHigh ? 'ok' : l.capped ? 'warn' : 'info';
    el.className = `cap-panel ${tone}`; el.hidden = false;
    el.innerHTML = `<div class="cap-hd"><span class="cap-ic">${CAP_IC[tone]}</span><div><small>What sets the grade</small><b>${esc(l.headline)}</b></div>${l.allHigh || l.score == null ? '' : `<span class="cap-score"><small>${esc(l.label)}</small>${l.score}</span>`}</div>`
      + (l.reason && !l.allHigh ? `<p class="cap-why">${esc(l.reason)}</p>` : '')
      + (l.raise ? `<p class="cap-raise">${esc(l.raise)}</p>` : '')
      + (l.unread.length ? `<p class="cap-note">Not measured from this photo: ${esc(l.unread.join(', '))}.</p>` : '')
      + (reasons.length ? `<div class="cap-conf"><small>${esc(g.label)} confidence because</small><ul>${reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>` : '');
    const subs = qsa('#subs .sub'), i = SUB_KEYS.indexOf(l.key);
    subs.forEach(s => s.classList.remove('cap'));
    if (!l.allHigh && subs[i]) subs[i].classList.add('cap');
  }
  function renderEdges(r, cc) {
    const grid = $('edgeGrid'); grid.innerHTML = ''; if (!r.edges || !r.edges.sides) { $('edgesPanel').hidden = true; return; }
    $('edgesPanel').hidden = false;
    const k = current.scale || 1, size = Math.round(Math.min(cc.width, cc.height) * 0.22);
    for (const side of ['top', 'right', 'bottom', 'left']) {
      const e = r.edges.sides[side] || {}, segs = e.segs || [];
      const worst = segs.length ? segs.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a)) : null;
      const rect = GradeCore.edgeCropRect(side, cc.width, cc.height, size, worst ? (worst[0] + worst[1]) / 2 * k : null);
      const d = document.createElement('div'); d.className = 'corner'; const cv = document.createElement('canvas'); cv.width = 180; cv.height = 180; const x = cv.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(cc, rect.x, rect.y, rect.w, rect.h, 0, 0, 180, 180);
      // mark the worn runs that fall inside this crop, on the cut edge itself
      const horiz = side === 'top' || side === 'bottom', off = horiz ? rect.x : rect.y, sc = 180 / rect.w;
      x.strokeStyle = '#fb923c'; x.lineWidth = 5; x.lineCap = 'round'; x.shadowColor = '#fb923c'; x.shadowBlur = 8;
      for (const [a, b] of segs) { const A = (a * k - off) * sc, B = (b * k - off) * sc; if (B < 0 || A > 180) continue; const p = Math.max(0, A), q = Math.min(180, B), e0 = 4; x.beginPath();
        if (side === 'top') { x.moveTo(p, e0); x.lineTo(q, e0); } if (side === 'bottom') { x.moveTo(p, 180 - e0); x.lineTo(q, 180 - e0); } if (side === 'left') { x.moveTo(e0, p); x.lineTo(e0, q); } if (side === 'right') { x.moveTo(180 - e0, p); x.lineTo(180 - e0, q); } x.stroke(); }
      const f = e.frac, na = f === null || f === undefined;
      const col = na ? '#334155' : f < 0.006 ? '#34d399' : f < 0.03 ? '#fbbf24' : '#f87171';
      const label = na ? (e.lip ? 'Case edge' : e.cropped ? 'Cut off' : e.patternedUnreliable ? 'Striped' : 'n/a') : f < 0.006 ? 'Clean' : f < 0.03 ? 'Light wear' : 'Worn';
      d.style.setProperty('--cc', col); d.append(cv); d.insertAdjacentHTML('beforeend', `<b style="color:${col}">${label}</b><small>${side}${na ? '' : ` · ${(f * 100).toFixed(1)}%`}</small>`); grid.append(d);
    }
  }
  function renderSide() {
    const r = current.res[S.viewSide], cc = current.card[S.viewSide], v = qs('.viewer');
    v.style.setProperty('--ar', `${cc.width}/${cc.height}`);
    const c = $('cardCanvas'); c.width = cc.width; c.height = cc.height; c.getContext('2d').drawImage(cc, 0, 0);
    drawOverlay(); renderCorners(r, cc); renderEdges(r, cc);
    const notes = [...r.notes];
    if (r.centering.ok && Math.max(r.centering.tb[0], r.centering.tb[1]) >= 68 && Math.max(r.centering.lr[0], r.centering.lr[1]) <= 56) notes.push('Top and bottom borders differ a lot while left/right are even. Some designs print a deeper bottom border, so check T/B by eye.');
    const ls = Object.values(r.edges.sides); if (ls.some(s => s.lightBorder)) notes.push('Light border: whitening is hard to see on white or silver borders, so edges were checked for chipping only.');
    if (!notes.length) notes.push('Good photo: sharp, even light, card edges found.');
    $('notes').innerHTML = notes.map(n => `<li>${n}</li>`).join('');
  }
  function drawOverlay() {
    const r = current.res[S.viewSide], cc = current.card[S.viewSide], o = $('overlay'), k = current.scale || 1; o.width = cc.width; o.height = cc.height; const x = o.getContext('2d'), L = S.layers, W = o.width, H = o.height, u = W / 750;
    x.lineCap = 'round'; x.font = `700 ${Math.round(17 * u)}px system-ui,sans-serif`;
    const tag = (t, px, py, col) => { const w = x.measureText(t).width + 14 * u; x.fillStyle = 'rgba(5,8,14,.78)'; x.beginPath(); x.roundRect(px - w / 2, py - 13 * u, w, 26 * u, 8 * u); x.fill(); x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, px, py + 1); };
    if (L.centering && r.centering.ok) { const i = r.centering.inner, s = v => v * k; x.setLineDash([10 * u, 7 * u]); x.lineWidth = 2.5 * u; x.strokeStyle = '#22d3ee'; x.shadowColor = '#22d3ee'; x.shadowBlur = 8; x.strokeRect(s(i.x0), s(i.y0), s(i.x1 - i.x0), s(i.y1 - i.y0)); x.setLineDash([]); x.shadowBlur = 0;
      const lr = r.centering.lr, tb = r.centering.tb; tag(`${Math.round(lr[0])}`, s(i.x0) / 2 + 20 * u, H / 2, '#a5f3fc'); tag(`${Math.round(lr[1])}`, W - s(W / k - i.x1) / 2 - 20 * u, H / 2, '#a5f3fc'); tag(`${Math.round(tb[0])}`, W / 2, s(i.y0) / 2 + 16 * u, '#a5f3fc'); tag(`${Math.round(tb[1])}`, W / 2, H - s(H / k - i.y1) / 2 - 16 * u, '#a5f3fc'); }
    if (L.print) for (const l of r.printLines) { x.strokeStyle = 'rgba(244,114,182,.95)'; x.lineWidth = 3 * u; x.shadowColor = '#f472b6'; x.shadowBlur = 10; x.setLineDash([16 * u, 8 * u]); x.beginPath(); if (l.orient === 'v') { x.moveTo(l.pos * k, 0); x.lineTo(l.pos * k, H); } else { x.moveTo(0, l.pos * k); x.lineTo(W, l.pos * k); } x.stroke(); x.setLineDash([]); x.shadowBlur = 0; tag('Print line', l.orient === 'v' ? l.pos * k : W * 0.78, l.orient === 'v' ? H * 0.12 : l.pos * k - 20 * u, '#fbcfe8'); }
    if (L.scratch) r.scratches.forEach(s => { x.strokeStyle = 'rgba(248,113,113,.95)'; x.lineWidth = 5 * u; x.shadowColor = '#f87171'; x.shadowBlur = 12; x.beginPath(); x.moveTo(s.p0[0] * k, s.p0[1] * k); x.lineTo(s.p1[0] * k, s.p1[1] * k); x.stroke(); x.shadowBlur = 0; x.lineWidth = 2 * u; x.strokeStyle = 'rgba(248,113,113,.7)'; x.beginPath(); x.arc(s.x * k, s.y * k, s.len * k / 2 + 10 * u, 0, 7); x.stroke(); });
    if (L.edges) { x.strokeStyle = '#fb923c'; x.lineWidth = 7 * u; x.shadowColor = '#fb923c'; x.shadowBlur = 10;
      for (const [side, s] of Object.entries(r.edges.sides)) for (const [a, b] of s.segs) { x.beginPath(); const A = a * k, B = b * k, e = 4 * u; if (side === 'top') { x.moveTo(A, e); x.lineTo(B, e); } if (side === 'bottom') { x.moveTo(A, H - e); x.lineTo(B, H - e); } if (side === 'left') { x.moveTo(e, A); x.lineTo(e, B); } if (side === 'right') { x.moveTo(W - e, A); x.lineTo(W - e, B); } x.stroke(); }
      x.shadowBlur = 0; for (const c of r.corners) { if (!c.measurable || c.wear < 0.15) continue; const cx = c.x < 10 ? 0 : W, cy = c.y < 10 ? 0 : H; x.strokeStyle = c.wear > 0.5 ? '#f87171' : '#fbbf24'; x.lineWidth = 3.5 * u; x.beginPath(); x.arc(cx, cy, 60 * u, 0, 7); x.stroke(); } }
  }
  function renderCorners(r, cc) {
    const grid = $('cornerGrid'); grid.innerHTML = '';
    const src = current.shot && current.shot[S.viewSide];
    r.corners.forEach((c, i) => {
      const d = document.createElement('div'); d.className = 'corner'; const cv = document.createElement('canvas'); cv.width = 180; cv.height = 180; const x = cv.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      const pt = (src && src.quad && src.quad[i]) || c.src;
      if (src && src.canvas && pt) {
        const side = Math.hypot(src.quad[1][0] - src.quad[0][0], src.quad[1][1] - src.quad[0][1]) || src.canvas.width;
        const rect = GradeCore.cornerCropRect(pt[0], pt[1], Math.max(48, side * 0.065));
        x.drawImage(src.canvas, rect.x, rect.y, rect.w, rect.h, 0, 0, 180, 180);
      } else {
        const S0 = Math.round(cc.width * 0.18);
        const sx = (c.x < 10 ? 0 : cc.width) - S0 / 2, sy = (c.y < 10 ? 0 : cc.height) - S0 / 2;
        x.drawImage(cc, sx, sy, S0, S0, 0, 0, 180, 180);
      }
      x.strokeStyle = 'rgba(34,211,238,.95)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(90, 78); x.lineTo(90, 102); x.moveTo(78, 90); x.lineTo(102, 90); x.stroke();
      const col = !c.measurable ? '#334155' : c.wear > 0.5 ? '#f87171' : c.wear > 0.15 ? '#fbbf24' : '#34d399'; d.style.setProperty('--cc', col);
      const label = !c.measurable ? 'n/a' : c.wear > 0.5 ? 'Worn' : c.wear > 0.15 ? 'Light wear' : 'Sharp';
      d.append(cv); d.insertAdjacentHTML('beforeend', `<b style="color:${col}">${label}</b><small>${c.name.replace('-', ' ')}</small>`); grid.append(d);
    });
  }

  // ---------- Scan & Price ----------
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmtDay = d => { if (!d) return ''; const t = new Date(String(d).slice(0, 10) + 'T12:00:00Z'); return isNaN(t) ? '' : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); };
  const GAME = { pokemon: 'Pokémon', magic: 'Magic', sports: 'Sports' };
  const ARROW = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>', EXT = '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/></svg>';
  function slimIdent(id) { if (!id || id.status === 'loading') return null; const { read, parsed, ...rest } = id; return rest; }
  function histPrice(i) { const c = i.ident && i.ident.card, h = c && IdParse.headline(c.prices); return h ? `<small class="hp">${IdParse.money(h.value, h.currency)} · ${esc(h.source)}</small>` : ''; }
  function setIdent(r, tok) {
    // Pixel parallel hint: the border pixels already read the parallel off the warped
    // card (Red White Blue / Silver Prizm). When OCR found no parallel, apply it —
    // marked as pixels so the editable Parallel field shows where it came from and
    // the user can correct it. Never overrides a parallel OCR did read.
    if (r && (r.status === 'ok' || r.status === 'partial') && r.card && r.card.game === 'sports' && !r.card.parallel) {
      const bp = (current && current.res && current.res.front && current.res.front.borderParallel) || (S.res.front && S.res.front.borderParallel);
      if (bp && bp.parallel) {
        r.card.parallel = bp.parallel; r.card.parallelSource = 'pixels';
        r.card.unsure = IdParse.unsureFor('sports', r.card, {});
        r.score = IdParse.scoreConf('sports', r.card);
      }
    }
    if (tok === S.tok) S.ident = r;
    if (current && (current.tok === tok || tok === 'cur')) { current.ident = r; updateHistIdent(current); renderMV(); if (cur === 'price') renderPrice(); if (cur === 'result') renderDecision(); }
  }
  function updateHistIdent(c) { const h = loadHist(), it = h.find(x => x.id === c.t); if (!it) return; it.ident = slimIdent(c.ident); try { localStorage.setItem(HKEY, JSON.stringify(h)); } catch {} }
  function startIdentify(game = 'auto') {
    const P = S.photo.front, tok = S.tok; if (!P) return;
    S.ident = { status: 'loading', step: 'Reading the card text' };
    (async () => {
      try {
        const warp = async photo => {
          const out = await call('warp', photo.img, photo.quad), id = new ImageData(new Uint8ClampedArray(out.card.buf), out.card.w, out.card.h), c = document.createElement('canvas');
          c.width = id.width; c.height = id.height; c.getContext('2d').putImageData(id, 0, 0); return c;
        };
        const front = await warp(P), back = S.photo.back ? await warp(S.photo.back) : null;
        const step = m => { const o = tok === S.tok ? S.ident : null; if (o && o.status === 'loading') { o.step = m; if (current && current.tok === tok) { current.ident = o; renderMV(); } } };
        const r = await Identify.identify(front, { game, step, back });
        track('identify', { status: r.status, game: r.game || 'none', engine: r.read && r.read.engine });
        setIdent(r, tok);
      } catch (e) { console.error(e); setIdent({ status: 'error', error: String(e.message || e) }, tok); }
    })();
  }
  function renderMV() {
    const el = $('mvPanel'); if (!el || !current) return; const id = current.ident || { status: 'none' }, c = id.card;
    if (id.status === 'loading') { el.className = 'mv loading'; el.innerHTML = `<div class="mv-thumb sk"></div><div class="mv-body"><small class="mv-k">Scan &amp; Price</small><b>Identifying card…</b><span class="mv-step">${esc(id.step || '')}</span></div><div class="mv-spin"></div>`; return; }
    if ((id.status === 'ok' || id.status === 'partial') && c) {
      const h = IdParse.headline(c.prices), thumb = c.thumb || c.img;
      const named = c.name || [c.team, c.brand].filter(Boolean).join(' · ') || 'Card partly read';
      const check = id.status === 'partial' || id.conf === 'low' || (id.score != null && id.score < 85);
      el.className = 'mv ok';
      el.innerHTML = `<div class="mv-thumb">${thumb ? `<img src="${esc(thumb)}" alt="">` : `<span>${esc((named || '?')[0])}</span>`}</div>
        <div class="mv-body"><small class="mv-k">${esc(GAME[c.game] || '')}${id.score != null ? ' · ' + id.score + '/100' : ''}${check ? ' · confirm match' : ''}</small><b>${esc(named)}</b><span>${esc([c.set || [c.year, c.brand].filter(Boolean).join(' '), c.number && '#' + c.number, c.parallel, c.team, c.edition || (c.finish === 'foil' ? 'Foil' : ''), c.insert].filter(Boolean).join(' · '))}</span></div>
        <div class="mv-val"><div>${h ? `<b>${IdParse.money(h.value, h.currency)}</b><small>${esc(h.source)} · ${esc(fmtDay(h.date))}</small>` : `<small class="mv-sales">${id.status === 'partial' ? 'Confirm name' : 'Recent sales'}</small>`}</div>${ARROW}</div>`;
      return;
    }
    el.className = 'mv none';
    el.innerHTML = `<div class="mv-thumb"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg></div><div class="mv-body"><small class="mv-k">Scan &amp; Price</small><b>${id.fromHistory ? 'Find this card' : id.status === 'error' ? 'Couldn\'t reach the card databases' : 'Couldn\'t read the card name'}</b><span>Search by name to see prices and recent sales</span></div><div class="mv-val">${ARROW}</div>`;
  }
  $('mvPanel').onclick = () => { if (!current) return; if (current.ident && current.ident.status === 'loading') { toast('Still identifying… one moment'); return; } show('price'); renderPrice(); };

  // ---------- Submit or skip ----------
  // One plain call per scan, from the grade estimate + the completed-auction
  // prices. The decision is computed once the sales load (cached 24h by
  // Identify.recentSales, so the price screen reuses the same fetch), saved
  // into history with the scan, and never shown as certain when the inputs
  // are thin — the module caps those at UNSURE. Fee override: there is no
  // settings screen in the app, so the fee and return shipping are editable
  // on the decision card itself and stored on-device.
  const FEE_KEY = 'cpg.gradingFees.v1';
  function loadFees() { try { const f = JSON.parse(localStorage.getItem(FEE_KEY) || 'null'); if (f && Number.isFinite(+f.fee) && Number.isFinite(+f.shipping)) return { fee: +f.fee, shipping: +f.shipping }; } catch {} return null; }
  function saveFees(f) { try { localStorage.setItem(FEE_KEY, JSON.stringify(f)); } catch {} }
  function updateHistDecision(c) { const h = loadHist(), it = h.find(x => x.id === c.t); if (!it) return; it.decision = c.decision || null; try { localStorage.setItem(HKEY, JSON.stringify(h)); } catch {} }
  async function renderDecision() {
    const el = $('decisionPanel'); if (!el || !current) return;
    const id = current.ident || { status: 'none' }, g = current.grade, mine = current;
    if (id.status !== 'ok' || !id.card || !g) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    if (!current.sales && !current.salesState) {
      current.salesState = 'loading';
      el.innerHTML = '<h3>Submit or skip?</h3><div class="note">Checking recent sales for graded prices…</div>';
      try { const r = await Identify.recentSales(id.card); if (current !== mine) return; current.salesState = 'done';
        const report = r.ok && r.sales ? IdParse.compReport(r.sales, id.card) : null;
        current.sales = report && report.sales ? report.sales : []; updateHistDecision(current); renderDecision(); }
      catch { if (current !== mine) return; current.salesState = 'done'; current.sales = []; renderDecision(); }
      return;
    }
    if (!current.sales) { el.innerHTML = '<h3>Submit or skip?</h3><div class="note">Checking recent sales for graded prices…</div>'; return; }
    const h = IdParse.headline(id.card.prices);
    const rawValue = id.card.game === 'sports' ? null : (h ? h.value : null); // sports raw comes from the sales themselves
    const fees = loadFees();
    const d = SubmitSkip.decideSubmit({ grade: g, idScore: id.score != null ? id.score : 0, unsure: id.card.unsure || [], identStatus: 'ok', rawValue, sales: current.sales, fees });
    current.decision = d; updateHistDecision(current);
    if (!d) { el.hidden = true; el.innerHTML = ''; return; }
    const gp = d.gradePrices, money = SubmitSkip.money;
    const gradeLine = gr => { const p = gp.psa[gr]; return p ? `${money(p.median)} · ${p.count} sale${p.count === 1 ? '' : 's'}` : gp.overall ? `no PSA ${gr} sales — using all-sales median ${money(gp.overall.median)} (estimate)` : `no PSA ${gr} sales`; };
    const verdictWord = { SUBMIT: 'Submit it', SKIP: 'Skip — sell it raw', UNSURE: 'Not sure yet' }[d.verdict];
    const verdictCls = d.verdict === 'SUBMIT' ? 'ok' : 'warn';
    el.innerHTML = `<h3>Submit or skip?</h3>
      <div class="headline"><b>${esc(verdictWord)}</b><span class="badge ${verdictCls}">${d.verdict}</span><small>Est. grade ${g.range[0]}–${g.range[1]} · match ${id.score != null ? id.score + '/100' : 'n/a'}</small></div>
      ${d.expectedValue != null ? `<div class="rows">
        <div class="row"><div><b>Raw value</b><small>${d.rawValue != null ? money(d.rawValue) + (id.card.game === 'sports' ? ' · median of ungraded sales' : ' · ' + esc(h.source)) : 'Not found'}</small></div></div>
        <div class="row"><div><b>Expected graded value</b><small>${money(d.expectedValue)} · weighted over grades ${g.range[0]}–${g.range[1]}${d.expectedParts && d.expectedParts.some(p => p.estimated) ? ' · some grades estimated from the all-sales median' : ''}</small></div></div>
        <div class="row"><div><b>PSA 9</b><small>${esc(gradeLine(9))}</small></div></div>
        <div class="row"><div><b>PSA 10</b><small>${esc(gradeLine(10))}</small></div></div>
        ${d.tier ? `<div class="row"><div><b>Grading fee — PSA ${esc(d.tier.tier)}</b><small>${money(d.fee)} · ${esc(d.tier.turnaround)} · covers up to ${money(d.tier.maxValue)}</small></div></div>
        <div class="row"><div><b>Return shipping</b><small>${money(d.shipping)} · estimate, edit below</small></div></div>
        <div class="row"><div><b>Net gain if you grade it</b><small>${d.netGain >= 0 ? '+' : ''}${money(d.netGain)} vs selling raw</small></div></div>` : ''}
      </div>` : ''}
      ${d.reasons.map(r => `<div class="note" style="margin-top:6px">${esc(r)}</div>`).join('')}
      ${d.changes.length ? `<div class="px-h" style="margin-top:12px"><h3>What would change the call</h3></div>${d.changes.map(c => `<div class="note" style="margin-top:6px">${esc(c)}</div>`).join('')}` : ''}
      <div class="px-h" style="margin-top:12px"><h3>Your grading costs</h3><small>saved on this phone</small></div>
      <div class="rows"><div class="row"><div><b>Grading fee $</b><small>Leave blank to use the PSA tier above</small></div><input id="decFee" type="number" min="0" step="0.01" inputmode="decimal" style="width:90px;text-align:right" value="${fees ? fees.fee : ''}" placeholder="${d.fee != null ? d.fee : ''}"></div>
      <div class="row"><div><b>Return shipping $</b><small>PSA return postage starts at $19.99 for 1–4 cards</small></div><input id="decShip" type="number" min="0" step="0.01" inputmode="decimal" style="width:90px;text-align:right" value="${fees ? fees.shipping : ''}" placeholder="${d.shipping != null ? d.shipping : '20'}"></div></div>
      <button class="btn ghost" id="decSave" style="margin-top:8px">Update costs</button>
      <p class="muted tiny" style="margin-top:8px">Fees: PSA's published trading-card tiers, checked 8 Nov 2026 (psacard.com). PSA changes fees and pauses tiers — the Value tier was paused June–October 2026 — so check before you submit. This is an estimate, not a guarantee of the grade or the price.</p>
      <div id="resalePanel"></div>`;
    $('decSave').onclick = () => {
      const f = parseFloat($('decFee').value), s = parseFloat($('decShip').value);
      if (Number.isFinite(f) || Number.isFinite(s)) saveFees({ fee: Number.isFinite(f) ? f : (d.fee != null ? d.fee : SubmitSkip.PSA_FEES[0].fee), shipping: Number.isFinite(s) ? s : SubmitSkip.DEFAULT_SHIPPING });
      else { try { localStorage.removeItem(FEE_KEY); } catch {} }
      toast('Costs updated'); renderDecision();
    };
    renderResale(d);
  }

  // ---------- List on Resale Hub ----------
  // One tap from the result screen: sends the identified card, the comp price and
  // a small thumbnail to the shop's seller endpoint. Sign-in is the shop's own
  // Firebase email/password account (the same one the shop uses); the session is
  // kept by Firebase Auth, so the password is only asked the first time.
  function renderResale(d) {
    const el = $('resalePanel'); if (!el || !current || typeof Resale === 'undefined') return;
    const id = current.ident || {}, c = id.card;
    if (!c || id.status !== 'ok') { el.innerHTML = ''; return; }
    if (current.listed) {
      el.innerHTML = `<div class="px-h" style="margin-top:12px"><h3>Resale Hub</h3><small>listed</small></div><div class="note" style="margin-top:6px">Listed on Resale Hub — <a href="${esc(current.listed.url)}" target="_blank" rel="noopener">view it in the shop</a>.</div>`;
      return;
    }
    const built = Resale.buildListing(c, d.rawValue, null);
    el.innerHTML = `<div class="px-h" style="margin-top:12px"><h3>Resale Hub</h3><small>sell it from the shop</small></div>` +
      (built.error ? `<div class="note" style="margin-top:6px">${esc(built.error)}</div>`
      : `<div class="rows"><div class="row"><div><b>${esc(built.listing.title)}</b><small>${SubmitSkip.money(built.listing.price)} · ${esc(built.listing.condition)} · stock 1 · shows in the shop once listed</small></div></div></div>
      <div class="fields" style="margin-top:8px"><label><span>Shop email</span><input id="resaleEmail" type="email" placeholder="you@example.com" autocomplete="email"></label><label><span>Shop password</span><input id="resalePass" type="password" placeholder="Resale Hub password" autocomplete="current-password"></label></div>
      <button class="btn primary" id="resaleList" style="margin-top:8px">List on Resale Hub — ${SubmitSkip.money(built.listing.price)}</button>
      <div id="resaleMsg" style="margin-top:8px"></div>`);
    const btn = $('resaleList'); if (!btn) return;
    btn.onclick = async () => {
      const email = $('resaleEmail').value.trim(), pass = $('resalePass').value;
      const msg = $('resaleMsg');
      if (!email || !pass) { msg.innerHTML = '<div class="note">Enter the email and password for your Resale Hub shop account.</div>'; return; }
      btn.disabled = true; btn.textContent = 'Listing…'; msg.innerHTML = '';
      try {
        const listed = await Resale.listOnResaleHub(c, d.rawValue, current.card.front, email, pass);
        const url = 'https://resale-hub-6a648.web.app/item.html?id=' + encodeURIComponent(listed.id || '');
        current.listed = { id: listed.id || '', url }; updateHistDecision(current); renderResale(d);
        toast('Listed on Resale Hub');
      } catch (e) { btn.disabled = false; btn.textContent = 'List on Resale Hub — ' + SubmitSkip.money(built.listing.price); msg.innerHTML = `<div class="note">${esc(e.message || 'Listing failed.')}</div>`; }
    };
  }

  let pxGame = 'pokemon', salesFilter = 'all';
  function renderPrice() {
    const id = current.ident || { status: 'none' }, c = (id.status === 'ok' || id.status === 'partial') ? id.card : null;
    pxGame = (c && c.game) || id.game || pxGame;
    qsa('#pxGame button').forEach(b => b.classList.toggle('on', b.dataset.g === pxGame));
    $('pxSub').textContent = c ? `${GAME[c.game]} · ${c.db ? 'matched via ' + c.db : 'from the card text'}` : 'Scan & Price';
    // hero
    const scan = current.card.front ? current.card.front.toDataURL('image/jpeg', 0.8) : '';
    if (c) {
      const conf = id.conf === 'high' ? ['ok', c.game === 'sports' ? 'Player verified' : 'Name + number matched'] : id.conf === 'manual' ? ['ok', 'Picked by you'] : ['warn', 'Best match. Check it'];
      $('pxHero').innerHTML = `<div class="px-art"><img src="${esc(c.img || scan)}" alt="${esc(c.name)}">${c.img && scan ? `<img class="px-mine" src="${scan}" alt="Your scan">` : ''}</div>
        <div class="px-id"><span class="badge ${conf[0]}">${conf[1]}</span><h2>${esc(c.name || 'Unknown player')}</h2>
        <p>${esc([c.set || [c.year, c.brand].filter(Boolean).join(' '), c.number && '#' + c.number + (c.total ? '/' + c.total : ''), c.rarity, c.edition || (c.finish === 'foil' ? 'Foil' : ''), c.insert, c.team].filter(Boolean).join(' · '))}</p>
        ${id.read ? `<small class="muted">Text read on device with ${esc(id.read.engine)}</small>` : ''}</div>`;
    } else $('pxHero').innerHTML = `<div class="px-art"><img src="${scan}" alt="Your scan"></div><div class="px-id"><span class="badge warn">Not identified</span><h2>Which card is this?</h2><p>The name couldn't be read clearly. Pick the game below and search by name.</p></div>`;
    renderPrices(c); renderDetails(c, id); renderSports(c); renderSales(c); renderListed(c); renderAlts(id);
  }
  // Full card details + what the photo did NOT confirm (shown, never guessed).
  function renderDetails(c, id) {
    const el = $('pxDetails'); if (!c) { el.hidden = true; el.innerHTML = ''; return; } el.hidden = false;
    const rows = [], add = (k, v) => { if (v !== '' && v != null && v !== false) rows.push([k, String(v)]); };
    if (c.game === 'pokemon') {
      add('Year', c.year); add('Set', c.set + (c.setId ? ' (' + c.setId + ')' : '')); add('Card #', c.number + (c.total ? ' / ' + c.total : '') + (c.totalAll && c.totalAll !== c.total ? ' · ' + c.totalAll + ' in set' : ''));
      add('Rarity', c.rarity); add('Print variants', (c.variants || []).join(', ')); add('Illustrator', c.illustrator);
      add('HP', c.hp === '' ? '' : c.hp + ' HP'); add('Stage', c.stage); add('Type', (c.types || []).join(', '));
      add('Regulation mark', c.regulationMark); add('Pokédex #', (c.dexId || []).join(', '));
      add('Legal in', Object.keys(c.legal || {}).filter(k => c.legal[k]).map(k => k[0].toUpperCase() + k.slice(1)).join(', '));
    } else if (c.game === 'magic') {
      add('Year', c.year); add('Set', c.set + (c.setCode ? ' (' + c.setCode.toUpperCase() + ')' : '')); add('Collector #', c.number);
      add('Rarity', c.rarity); add('Artist', c.artist); add('Finishes', (c.finishes || []).join(', '));
      add('Promo', c.promo ? (c.promoTypes || []).join(', ') || 'Yes' : ''); add('Full art', c.fullArt ? 'Yes' : ''); add('Border', c.borderColor);
      add('Reprint', c.reprint ? 'Yes' : ''); add('Reserved list', c.reserved ? 'Yes' : '');
      add('Legal in', (c.legal || []).join(', '));
    } else if (c.game === 'sports') {
      add('Year', c.year); add('Set / brand', c.brand); add('Team', c.team); add('Card #', c.number);
      add('Parallel', c.parallel); add('Insert', c.insert); add('Serial #', c.serial);
      add('Player verified', c.verified ? 'Wikipedia' : ''); if (c.fromSales) add('Completed from', 'Sales data filled in: ' + c.fromSales);
    }
    el.innerHTML = `<div class="px-h"><h3>Card details</h3><small>${id.score != null ? 'Match ' + id.score + '/100' : ''}${c.db ? ' · ' + esc(c.db) : ''}</small></div>` +
      (rows.length ? `<div class="rows">${rows.map(([k, v]) => `<div class="row"><div><b>${esc(k)}</b><small>${esc(v)}</small></div></div>`).join('')}</div>` : '<div class="note">No extra details from the database for this card.</div>') +
      ((c.unsure || []).length ? `<div class="px-h" style="margin-top:12px"><h3>Check before you list</h3><small>not confirmed</small></div>${c.unsure.map(u => `<div class="note" style="margin-top:6px">${esc(u)}</div>`).join('')}` : '');
  }
  // Sports price = the recent-sales summary (median/low/high of completed eBay auctions).
  // Also fills fields the OCR missed from CardSight's matched card — labeled, never silent.
  // When the card has a parallel, the summary prefers sales of that exact parallel; if
  // none exist it falls back to base-version sales and says so plainly.
  function renderSportsPrice(c, r) {
    const box = $('pxSportsPrice'); if (!box) return;
    const m = IdParse.salesMatch(r.sales || []);
    if (m) {
      const filled = [];
      if (!c.year && m.year) { c.year = m.year; filled.push('year'); }
      if (!c.brand && m.release) { c.brand = m.release; filled.push('set'); }
      if (!c.number && m.number) { c.number = m.number; filled.push('number'); }
      if (!c.parallel && m.parallel) { c.parallel = m.parallel; filled.push('parallel'); }
      if (filled.length) { c.fromSales = filled.join(', '); updateHistIdent(current); renderDetails(c, current.ident); renderSports(c); }
    }
    const report = IdParse.compReport(r.sales || [], c);
    if (!report || (!report.raw && !report.graded)) { box.innerHTML = '<div class="note">No completed sales matched this card' + (c.parallel ? ' and parallel' : '') + '. No price was estimated.</div>' + sourceLinks(c); return; }
    const block = (label, s) => !s ? '' : `<div class="headline"><b>${IdParse.money(s.median, s.currency)}</b><span>${label} · ${s.count} sold</span><small>${s.from && s.to ? esc(fmtDay(s.from)) + ' – ' + esc(fmtDay(s.to)) + ' · ' : ''}range ${IdParse.money(s.low, s.currency)} – ${IdParse.money(s.high, s.currency)} · CardSight</small></div>`;
    const dropped = [report.lots ? report.lots + (report.lots === 1 ? ' lot' : ' lots') : '', report.mismatch ? report.mismatch + ' mismatched' : '', report.outliers ? report.outliers + (report.outliers === 1 ? ' outlier' : ' outliers') : ''].filter(Boolean);
    box.innerHTML = block(report.base && c.parallel ? 'Raw sales · parallel not stated' : 'Raw sold', report.raw) + block('Graded sold', report.graded)
      + (dropped.length ? `<div class="note">Left out of the median: ${esc(dropped.join(' · '))}.</div>` : '')
      + '<div class="note">These are completed sales, not asking prices. Open a source below to check the listings yourself.</div>' + sourceLinks(c);
  }
  function sourceLinks(c) {
    const links = IdParse.priceLinks(c);
    if (!links.length) return '';
    return `<div class="src-links">${links.map(l => `<a class="btn ghost sm" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.source)}</a>`).join('')}</div>`;
  }
  function renderPrices(c) {
    const el = $('pxPrices');
    if (!c || c.game === 'sports') { el.hidden = !c; el.innerHTML = c ? `<div class="px-h"><h3>Sold comps</h3><small>Raw and graded, kept separate</small></div><div id="pxSportsPrice"><div class="note">Loading recent sales…</div></div><div class="note" style="margin-top:8px">Raw and graded sales are priced separately. Lots, other parallels and outliers are left out. If no source is configured, the links below are searches — no price is filled in.</div>` : ''; return; }
    el.hidden = false; const h = IdParse.headline(c.prices);
    el.innerHTML = `<div class="px-h"><h3>Market price</h3><small>${esc(c.db)}</small></div>` + (h ? `<div class="headline"><b>${IdParse.money(h.value, h.currency)}</b><span>${esc(h.source)} ${esc(h.kind.toLowerCase())} · ${esc(h.label)}</span><small>${h.dateNote ? esc(h.dateNote) + ' ' : 'Updated '}${esc(fmtDay(h.date))}</small></div>` : '<div class="note">No market price listed for this print yet.</div>') +
      `<div class="rows">${c.prices.map(p => `<a class="row" ${p.url ? `href="${esc(p.url)}" target="_blank" rel="noopener"` : ''}><span class="src ${p.source === 'TCGplayer' ? 'tp' : 'cm'}">${p.source === 'TCGplayer' ? 'TCG' : 'CM'}</span><div><b>${esc(p.source)} · ${esc(p.label)}</b><small>${esc(p.kind)}${p.low != null ? ` · low ${IdParse.money(+p.low, p.currency)}` : ''} · ${esc(fmtDay(p.date))}${p.via ? ' · via ' + esc(p.via) : ''}</small></div><strong>${IdParse.money(p.value, p.currency)}</strong></a>`).join('')}</div>`;
  }
  function renderSports(c) {
    const el = $('pxSports'); if (!c || c.game !== 'sports') { el.hidden = true; return; } el.hidden = false;
    const f = (k, label, ph, mode = 'text') => `<label><span>${label}</span><input data-k="${k}" value="${esc(c[k] || '')}" placeholder="${ph}" inputmode="${mode}" autocomplete="off"></label>`;
    const idn = (current && current.ident) || {};
    const needsConfirm = !c.confirmed && (idn.status === 'partial' || idn.conf !== 'high' || (idn.score != null && idn.score < 88));
    const identLine = [c.year, c.brand, c.team, c.number && '#' + c.number, c.parallel].filter(Boolean).join(' · ');
    el.innerHTML = (needsConfirm ? `<div class="confirm"><b>${c.name ? 'Confirm this match' : 'Player name was not read'}</b><p>${esc(c.name || 'Enter the player below')} · ${esc(identLine || 'Set and team were not read')}</p><p>Match ${idn.score != null ? idn.score + '/100' : 'n/a'}${c.parallelSource === 'pixels' ? ' · parallel read from the border colours' : ''}. Check the name, number and parallel before you trust the price.</p><button type="button" class="btn primary" id="pxConfirm">This is the card</button></div>` : '')
      + `<div class="px-h"><h3>Card details</h3><small>Edit anything that was misread</small></div><div class="fields">${f('name', 'Player', 'e.g. Nico Collins')}${f('year', 'Year', '2022', 'numeric')}${f('brand', 'Brand / set', 'Panini Prizm')}${f('number', 'Card #', '117')}${f('parallel', 'Parallel', 'Red White Blue Prizm')}${f('insert', 'Insert', 'Kaboom!')}${f('serial', 'Serial', '/99')}</div><button class="btn ghost" id="pxSave">Update recent sales</button>`;
    const applyFields = () => { qsa('[data-k]', el).forEach(i => c[i.dataset.k] = i.value.trim()); c.unsure = IdParse.unsureFor('sports', c, {}); if (current.ident) current.ident.score = IdParse.scoreConf('sports', c); };
    $('pxSave').onclick = () => { applyFields(); current.ident.conf = 'manual'; current.ident.status = c.name ? 'ok' : 'partial'; updateHistIdent(current); renderPrice(); renderMV(); toast('Details saved'); };
    const confirmBtn = $('pxConfirm');
    if (confirmBtn) confirmBtn.onclick = () => {
      applyFields();
      if (!c.name) { toast('Enter the player name first'); const n = el.querySelector('[data-k="name"]'); if (n) n.focus(); return; }
      c.confirmed = true; current.ident.conf = 'manual'; current.ident.status = 'ok'; current.ident.score = Math.max(current.ident.score || 0, 90);
      updateHistIdent(current); renderPrice(); renderMV(); toast('Match confirmed');
    };
  }
  const GRADED = /\b(PSA|BGS|SGC|CGC|AGS|TAG|ISA|BCCG|HGA)\s*-?\s*(10|\d(\.5)?)\b/i;
  function median(a) { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  async function renderSales(c) {
    const el = $('pxSales'); if (!c) { el.hidden = true; return; } el.hidden = false;
    const link = Identify.ebaySoldUrl(c), q = Identify.salesQuery(c), mine = current;
    const fallback = why => `<div class="px-h"><h3>Recent sales</h3></div><div class="note">${why} No price is shown unless a configured source returns real sold comps.</div>${sourceLinks(c)}<small class="q">Search: “${esc(q)}”</small>`;
    if (!(window.CPG_CONFIG && CPG_CONFIG.SALES_API)) { el.innerHTML = fallback('No sales source is configured in this build.'); return; }
    el.innerHTML = `<div class="px-h"><h3>Recent sales</h3><small>Loading…</small></div>${'<div class="sale sk"></div>'.repeat(3)}`;
    const r = await Identify.recentSales(c); if (current !== mine || cur !== 'price') return;
    if (!r.ok || !r.sales) { const why = { monthly_cap: 'The free monthly sales lookups are used up.', daily_cap: 'The daily lookup limit is reached.', not_configured: 'No sales source is configured in this build.' }[r.reason] || 'Sales data isn’t available right now.'; el.innerHTML = fallback(why); if (c.game === 'sports') { const box = $('pxSportsPrice'); if (box) box.innerHTML = '<div class="note">Sales data isn’t available right now. No price was estimated.</div>' + sourceLinks(c); } return; }
    if (c.game === 'sports') renderSportsPrice(c, r);
    const report = IdParse.compReport(r.sales, c);
    const kept = new Set((report && report.sales) || r.sales);
    const match = IdParse.salesMatch((report && report.sales) || r.sales || []);
    const all = r.sales.filter(x => !report || kept.has(x)).map(x => ({ ...x, g: x.grade || ((((x.title || '').match(GRADED)) || [])[0] || '').toUpperCase().replace(/\s*-\s*/, ' ') || '' }));
    const draw = () => {
      const list = all.filter(x => salesFilter === 'all' || (salesFilter === 'graded' ? x.g : !x.g)), vals = list.map(x => x.price);
      el.innerHTML = `<div class="px-h"><h3>Recent sales</h3><small>${list.length} completed auction${list.length === 1 ? '' : 's'} · ${esc(r.period || '90d').replace('d', ' days')}</small></div>
        ${vals.length ? `<div class="stats"><div><small>Median</small><b>${IdParse.money(median(vals), 'USD')}</b></div><div><small>Low</small><b>${IdParse.money(Math.min(...vals), 'USD')}</b></div><div><small>High</small><b>${IdParse.money(Math.max(...vals), 'USD')}</b></div></div>` : ''}
        ${match ? `<div class="note" style="margin-bottom:10px">Sales matched to this card: <b>${esc(match.name)} #${esc(match.number)}</b> · ${esc(match.year)} ${esc(match.release)} (${match.count} of ${match.total} sales with a match)</div>` : ''}
        <div class="seg sm" id="salesSeg">${[['all', 'All'], ['raw', 'Raw'], ['graded', 'Graded']].map(([k, l]) => `<button data-f="${k}" class="${salesFilter === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="sales">${list.slice(0, 20).map(x => `<a class="sale" href="${esc(x.url)}" target="_blank" rel="noopener">${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy">` : '<i></i>'}<div><b>${esc(x.title)}</b><small>${esc(fmtDay(x.date))} · ${esc(x.source === 'ebay' ? 'eBay' : x.source)}${x.g ? ` · <em>${esc(x.g)}</em>` : ''}</small></div><strong>${IdParse.money(x.price, x.currency || 'USD')}</strong></a>`).join('') || '<div class="note">No sales in this filter.</div>'}</div>
        <div class="sales-foot"><small>Titles are the sellers’ own. Check each listing matches your card. Sales data: CardSight AI${r.cached ? ' (cached)' : ''}.</small><a href="${esc(link)}" target="_blank" rel="noopener">More on eBay ${EXT}</a></div>`;
      qsa('#salesSeg button', el).forEach(b => b.onclick = () => { salesFilter = b.dataset.f; draw(); });
    };
    draw();
  }
  async function renderListed(c) {
    const el = $('pxListed'); if (!c) { el.hidden = true; return; } el.hidden = false; const mine = current;
    const head = sub => `<div class="px-h"><h3>Listed now <span class="ask-tag">Asking prices</span></h3><small>${sub}</small></div>`;
    const cta = why => head('Not sales') + `<div class="sales-cta alt-cta"><div><b>What sellers are asking today</b><small>${why}</small></div><a class="btn ghost" href="${esc(Identify.ebayActiveUrl(c))}" target="_blank" rel="noopener">Current eBay listings ${EXT}</a></div>`;
    if (!(window.CPG_CONFIG && CPG_CONFIG.SALES_API)) { el.innerHTML = cta('Opens active Buy It Now listings on eBay. Asking prices aren’t sale prices.'); return; }
    el.innerHTML = head('Loading…') + '<div class="sale sk"></div>'.repeat(2);
    const r = await Identify.listedNow(c); if (current !== mine || cur !== 'price') return;
    if (!r.ok || !r.items) { el.innerHTML = cta('Listings aren’t available right now. Opens eBay instead.'); return; }
    if (!r.items.length) { el.innerHTML = cta('No Buy It Now listings matched this card right now.'); return; }
    const v = r.items.map(x => x.price);
    el.innerHTML = head(`${r.items.length} active Buy It Now listing${r.items.length === 1 ? '' : 's'} · not sales`) +
      `<div class="stats ask"><div><small>Lowest ask</small><b>${IdParse.money(Math.min(...v), 'USD')}</b></div><div><small>Median ask</small><b>${IdParse.money(median(v), 'USD')}</b></div><div><small>Listings</small><b>${r.total > r.items.length ? r.total.toLocaleString('en-US') : r.items.length}</b></div></div>
      <div class="sales">${r.items.slice(0, 12).map(x => `<a class="sale" href="${esc(x.url)}" target="_blank" rel="noopener">${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy">` : '<i></i>'}<div><b>${esc(x.title)}</b><small>Asking · ${esc(x.condition || 'eBay')}${x.shipping ? ` · +${IdParse.money(x.shipping, 'USD')} ship` : x.shipping === 0 ? ' · free ship' : ''}</small></div><strong class="ask-p">${IdParse.money(x.price, x.currency || 'USD')}</strong></a>`).join('')}</div>
      <div class="sales-foot"><small>Live eBay listings. Asking prices, not what cards sold for.</small><a href="${esc(r.link)}" target="_blank" rel="noopener">All on eBay ${EXT}</a></div>`;
  }
  function altHtml(a) { return `<button class="alt" data-id="${esc(a.id)}">${a.thumb ? `<img src="${esc(a.thumb)}" alt="" loading="lazy">` : '<i></i>'}<b>${esc(a.name)}</b><small>${esc([a.set, a.number && '#' + a.number].filter(Boolean).join(' · '))}</small></button>`; }
  function renderAlts(id) {
    const alts = (id.alts || []).filter(a => !id.card || a.id !== id.card.id); $('pxAlts').innerHTML = alts.map(altHtml).join(''); $('pxAlts').hidden = !alts.length; $('pxResults').innerHTML = '';
    bindAlts($('pxAlts'), id.game);
  }
  function bindAlts(root, game) { qsa('.alt', root).forEach(b => b.onclick = async () => {
    b.classList.add('busy');
    try { const card = await Identify.byId(game, b.dataset.id), prev = current.ident || {}; const alts = [...(prev.card && prev.card.game === game && prev.card.id ? [{ id: prev.card.id, name: prev.card.name, number: prev.card.number, set: prev.card.set, thumb: prev.card.thumb }] : []), ...(prev.alts || [])].filter(a => a.id !== card.id);
      setIdent({ status: 'ok', game, card, alts, conf: 'manual', read: prev.read }, 'cur'); $('pxScroll').scrollTop = 0; track('identify_pick', { game }); }
    catch { toast('Could not load that card. Check your connection.'); } finally { b.classList.remove('busy'); } }); }
  qsa('#pxGame button').forEach(b => b.onclick = () => { pxGame = b.dataset.g; qsa('#pxGame button').forEach(x => x.classList.toggle('on', x === b)); $('pxQ').placeholder = pxGame === 'sports' ? 'Player name' : 'Search by card name'; });
  $('pxForm').onsubmit = async e => {
    e.preventDefault(); const q = $('pxQ').value.trim(); if (q.length < 2) return; $('pxQ').blur();
    if (pxGame === 'sports') { const prev = current.ident && current.ident.card && current.ident.card.game === 'sports' ? current.ident.card : {}; setIdent({ status: 'ok', game: 'sports', card: { ...prev, game: 'sports', id: 'sp-' + Date.now(), name: q, prices: [] }, alts: [], conf: 'manual' }, 'cur'); return; }
    $('pxResults').innerHTML = '<div class="note">Searching…</div>';
    try { const l = await Identify.search(pxGame, q); $('pxResults').innerHTML = l.length ? l.map(altHtml).join('') : '<div class="note">No cards found with that name.</div>'; bindAlts($('pxResults'), pxGame); }
    catch { $('pxResults').innerHTML = '<div class="note">Search failed. Check your connection.</div>'; }
  };

  // ---------- history (on-device only) ----------
  const loadHist = () => { try { return JSON.parse(localStorage.getItem(HKEY) || '[]'); } catch { return []; } };
  function slim(r) { if (!r) return null; const { quad, ...rest } = r; return rest; }
  function jpeg(cc, w) { const c = document.createElement('canvas'); c.width = w; c.height = Math.round(cc.height * w / cc.width); c.getContext('2d').drawImage(cc, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.82); }
  function saveHistory(cur) {
    const h = loadHist(); const item = { id: cur.t, t: cur.t, range: cur.grade.range, grade: cur.grade, res: { front: slim(cur.res.front), back: slim(cur.res.back) }, img: { front: jpeg(cur.card.front, 450), back: cur.card.back ? jpeg(cur.card.back, 450) : null }, ident: slimIdent(cur.ident), decision: cur.decision || null };
    h.unshift(item); while (h.length) { try { localStorage.setItem(HKEY, JSON.stringify(h.slice(0, 24))); break; } catch { h.pop(); } }
  }
  function renderHistory() {
    const h = loadHist(), el = $('history'); $('histCount').textContent = h.length ? `${h.length} saved on this phone` : '';
    if (!h.length) { el.innerHTML = '<div class="empty">Your condition reports will show up here.</div>'; return; }
    el.innerHTML = h.map(i => { const c = i.res.front.centering; return `<button class="h-item" data-id="${i.id}"><img src="${i.img.front}" alt=""><div class="meta" style="text-align:left"><b>${i.ident && i.ident.card && i.ident.card.name ? esc(i.ident.card.name) : `${new Date(i.t).toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${i.res.back ? 'Front + back' : 'Front only'}`}</b>${histPrice(i)}<small>${c.ok ? `Centering ${fmt(c.lr)} · ${fmt(c.tb)}` : 'Centering n/a'} · Surface ${i.grade.subs.surface}${i.decision ? ` · ${i.decision.verdict === 'SUBMIT' ? 'Submit' : i.decision.verdict === 'SKIP' ? 'Sell raw' : 'Unsure'}` : ''}</small></div><span class="pill">${i.range[0]}–${i.range[1]}</span></button>`; }).join('');
    qsa('.h-item', el).forEach(b => b.onclick = () => openHistory(+b.dataset.id));
  }
  async function openHistory(id) {
    const i = loadHist().find(x => x.id === id); if (!i) return;
    const toCanvas = src => new Promise(res => { if (!src) return res(null); const im = new Image(); im.onload = () => res(canvasFrom(im, im.width, im.height)); im.src = src; });
    const front = await toCanvas(i.img.front), back = await toCanvas(i.img.back);
    current = { res: i.res, card: { front, back }, grade: i.grade, t: i.t, scale: front.width / (i.res.front.landscape ? 1050 : 750), tok: -1, ident: i.ident || { status: 'none', fromHistory: true } };
    show('result'); renderResult();
  }

  // ---------- sheet ----------
  const closeSheet = () => $('sheet').classList.remove('open');
  $('infoBtn').onclick = () => $('sheet').classList.add('open'); $('closeSheet').onclick = closeSheet; $('sheet').onclick = e => { if (e.target.id === 'sheet') closeSheet(); };
  $('clearHist').onclick = () => { localStorage.removeItem(HKEY); renderHistory(); toast('Recent scans cleared'); };

  history.replaceState({ s: 'home' }, ''); renderHistory(); setTimeout(() => OCR.warm(), 1500);
  window.CPG = { S, renderPrice, renderMV, show, takePhoto, fromFile, analyze, showResults, openHistory, layoutAdjust, home, get current() { return current; } }; // test hooks
})();

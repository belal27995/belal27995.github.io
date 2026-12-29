/* بوابة الحضور — نسخة تجريبية (بيانات وهمية، بدون سيرفر) */
const ROSTER = [
  {id:'e-01111', name:'أحمد محمود سيد', code:'01111', pin:'2481', job:'فني صيانة', initial:'أ', secret:'JBSWY3DPEHPK3PXPJBSWY3DP', card:'CARD-8F3A2'},
  {id:'e-02222', name:'منى صابر حسن', code:'02222', pin:'7315', job:'محاسبة', initial:'م', secret:'KRSXG5CTMVRXEZLUKRSXG5CT', card:'CARD-1B7C4'}
];
const STEP = 30;

/* ---------- TOTP (HMAC-SHA1, 30s, 6 digits) ---------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32d(s){
  let bits = 0, val = 0; const out = [];
  for (const c of String(s).replace(/=+$/,'')) {
    const i = B32.indexOf(c.toUpperCase()); if (i < 0) continue;
    val = (val << 5) | i; bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}
async function totp(secret, step, offsetSec){
  const key = await crypto.subtle.importKey('raw', b32d(secret), {name:'HMAC', hash:'SHA-1'}, false, ['sign']);
  const counter = Math.floor((Date.now() + (offsetSec||0)*1000) / 1000 / step);
  const buf = new ArrayBuffer(8), dv = new DataView(buf);
  dv.setUint32(0, Math.floor(counter / 4294967296)); dv.setUint32(4, counter % 4294967296);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
  const o = sig[sig.length - 1] & 0x0f;
  const n = ((sig[o] & 0x7f) << 24) | (sig[o+1] << 16) | (sig[o+2] << 8) | sig[o+3];
  return String(n % 1000000).padStart(6, '0');
}
const stepLeft = () => STEP - (Math.floor(Date.now()/1000) % STEP);

/* ---------- state ---------- */
const LS = {
  get(k, d){ try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const S = {
  tab: location.hash === '#gate' ? 'gate' : 'phone',
  emp: 0,
  enrolled: LS.get('t_enrolled', false),
  offset: LS.get('t_offset', 0),
  queue: LS.get('t_queue', []),
  used: LS.get('t_used', []),
  log: LS.get('t_log', []),
  verdict: null,
  mode: 'scan',
  scan: '',
  code: '',
  pin: '',
  camOn: false
};
const persist = () => { LS.set('t_queue', S.queue); LS.set('t_used', S.used); LS.set('t_log', S.log); };
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.textContent = h; return e; };
const view = () => document.getElementById('view');

function toast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 2600);
}
function beep(ok){
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ac = new C(); const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = ok ? 880 : 320;
    g.gain.value = .08; o.connect(g); g.connect(ac.destination);
    o.start(); o.stop(ac.currentTime + (ok ? .12 : .3));
    setTimeout(() => ac.close(), 500);
  } catch {}
  if (navigator.vibrate) navigator.vibrate(ok ? 40 : [60, 60, 60]);
}
function netChip(){
  const c = document.getElementById('net');
  const on = navigator.onLine;
  c.textContent = on ? 'متصل' : 'بدون نت';
  c.className = 'chip' + (on ? '' : ' off');
}

/* ---------- QR ---------- */
function qrNode(text){
  const q = qrcode(0, 'M');
  q.addData(text); q.make();
  const box = el('div', 'qr');
  box.innerHTML = q.createSvgTag({cellSize: 4, margin: 2, scalable: true});
  return box;
}

/* ---------- phone view ---------- */
async function renderPhone(){
  document.getElementById('ttl').textContent = 'بطاقتي';
  const v = view(); v.replaceChildren();
  const e = ROSTER[S.emp];

  if (!S.enrolled){
    const c = el('div', 'card');
    c.append(el('div', 'muted', 'أول مرة بس: فعّل الصفحة والنت شغال، وضيفها على الشاشة الرئيسية. بعد كده تفتح من غير نت.'));
    const b = el('button', 'wide', 'فعّل على الموبايل');
    b.style.marginTop = '12px';
    b.onclick = () => {
      S.enrolled = true; LS.set('t_enrolled', true);
      toast('اتفعلت على الجهاز ده — جرّب تقفل النت وتفتحها تاني');
      renderPhone();
    };
    c.append(b);
    v.append(c);
    return;
  }

  const left = stepLeft();
  const code = await totp(e.secret, STEP, S.offset);
  const c = el('div', 'card');
  const who = el('div', 'row');
  const av = el('div', '');
  av.style.cssText = 'width:52px;height:52px;border-radius:14px;background:#dbe6f0;color:#5b7391;display:flex;align-items:center;justify-content:center;font-weight:800;flex:none';
  av.textContent = e.initial;
  const meta = el('div', '');
  meta.innerHTML = `<div style="font-weight:800">${e.name}</div><div class="muted">كود ${e.code} · ${e.job}</div>`;
  who.append(av, meta); c.append(who);

  const q = qrNode(code); q.id = 'qrBox'; c.append(q);
  c.append(el('div', 'code', code.replace(/(\d{3})(\d{3})/, '$1 $2')));

  const ring = el('div', 'row'); ring.style.cssText = 'justify-content:center;margin-top:6px';
  const pct = left / STEP;
  ring.innerHTML = `<svg class="ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#e3ecf4" stroke-width="4"/><circle cx="18" cy="18" r="15.5" fill="none" stroke="#0b6bcb" stroke-width="4" stroke-dasharray="97.4" stroke-dashoffset="${(97.4*(1-pct)).toFixed(1)}" stroke-linecap="round" transform="rotate(-90 18 18)"/></svg><div><div style="font-weight:800;font-size:18px">${left} ثانية</div><div class="muted">ويتغير لوحده</div></div>`;
  c.append(ring);
  c.append(el('div', 'muted', 'قرّب الشاشة من كاميرا البوابة. الكود بيتقبل مرة واحدة بس.'));
  v.append(c);

  const b = el('div', 'bar');
  b.innerHTML = '<span class="dot"></span> الكود شغال على الجهاز — مش محتاج نت';
  v.append(b);

  // switch dummy employee (test convenience)
  const sw = el('button', 'ghost wide', 'بدّل الموظف التجريبي');
  sw.style.margin = '0 12px';
  sw.onclick = () => { S.emp = (S.emp + 1) % ROSTER.length; renderPhone(); };
  v.append(sw);
}

/* ---------- gate view ---------- */
function renderGate(){
  document.getElementById('ttl').textContent = 'بوابة فرع الجيزة';
  const v = view(); v.replaceChildren();

  const c = el('div', 'card');
  c.append(el('div', 'muted', 'قرّب الكود من الكاميرا، أو اكتب رقم الكارد، أو رقم الموظف + الرقم السري.'));

  const row = el('div', 'row'); row.style.marginTop = '10px';
  const camBtn = el('button', '', S.camOn ? 'اقفل الكاميرا' : 'افتح الكاميرا');
  camBtn.onclick = () => { S.camOn ? stopCam() : startCam(); };
  const pinBtn = el('button', 'ghost', 'رقم + PIN');
  pinBtn.onclick = () => { S.mode = S.mode === 'pin' ? 'scan' : 'pin'; renderGate(); };
  row.append(camBtn, pinBtn); c.append(row);

  const wrap = el('div'); wrap.id = 'camWrap'; wrap.style.display = S.camOn ? 'block' : 'none';
  const vid = el('video'); vid.id = 'cam'; vid.setAttribute('playsinline', ''); vid.setAttribute('muted', ''); vid.muted = true; vid.autoplay = true;
  const cv = el('canvas'); cv.id = 'camView'; cv.width = 360; cv.height = 360;
  const frame = el('div', 'frame');
  const hint = el('div', 'hint', 'وجّه الكاميرا على كود الموبايل أو الكارد');
  wrap.append(vid, cv, frame, hint); c.append(wrap);

  const inp = el('input'); inp.id = 'scanIn'; inp.placeholder = 'كود الموبايل 6 أرقام، أو رقم الكارد';
  inp.value = S.scan || ''; inp.inputMode = 'numeric';
  inp.oninput = () => { S.scan = inp.value.trim(); };
  inp.style.marginTop = '10px';
  c.append(inp);
  const go = el('button', 'wide', 'تحقق'); go.style.marginTop = '8px';
  go.onclick = () => doScan();
  c.append(go);

  if (S.verdict){
    c.append(el('div', 'verdict ' + (S.verdict.kind || ''), S.verdict.text));
    if (S.verdict.who) c.append(el('div', 'muted', S.verdict.who));
    if (S.verdict.photoData){
      const im = el('img', 'photo'); im.src = S.verdict.photoData;
      im.style.cssText = 'object-fit:cover;padding:0';
      c.append(im);
      c.append(el('div', 'muted', 'لقطة من كاميرا البوابة · ' + new Date().toLocaleTimeString('ar-EG')));
    } else if (S.verdict.photo){
      c.append(el('div', 'photo', 'لقطة من كاميرا البوابة · ' + new Date().toLocaleTimeString('ar-EG')));
    }
  }
  v.append(c);

  if (S.mode === 'pin'){
    const k = el('div', 'card');
    k.append(el('div', 'muted', 'رقم الموظف'));
    const n = el('input'); n.id = 'pinCode'; n.placeholder = '01111'; n.inputMode = 'numeric';
    n.value = S.code || ''; n.oninput = () => S.code = n.value.trim(); k.append(n);
    k.append(el('div', 'muted', 'الرقم السري'));
    const p = el('input'); p.id = 'pinVal'; p.type = 'password'; p.placeholder = '••••';
    p.value = S.pin || ''; p.oninput = () => S.pin = p.value; k.append(p);
    const b = el('button', 'wide', 'تسجيل'); b.style.marginTop = '10px'; b.onclick = () => doPin();
    k.append(b); v.append(k);
  }

  const bar = el('div', 'bar');
  bar.innerHTML = `<span class="dot"></span> ${S.queue.length ? S.queue.length + ' بصمة في الانتظار — هتترفع لوحدها لما النت يرجع' : 'مفيش بصمات في الانتظار'}`;
  v.append(bar);

  const sync = el('button', 'ghost wide', 'مزامنة البصمات (' + S.queue.length + ')');
  sync.style.margin = '0 12px 4px';
  sync.onclick = () => {
    if (!S.queue.length) return toast('مفيش بصمات في الانتظار');
    const n = S.queue.length; S.queue = []; persist(); renderGate();
    toast('اترفعت ' + n + ' بصمة (تجريبي — مفيش سيرفر)');
  };
  v.append(sync);

  if (S.log.length){
    const l = el('div', 'card');
    l.append(el('div', 'muted', 'آخر البصمات'));
    S.log.slice(-6).reverse().forEach(x => {
      const r = el('div', 'logrow');
      r.innerHTML = `<span style="font-weight:700">${x.name}</span><span class="muted">${x.kind === 'in' ? 'دخول' : 'خروج'} · ${x.time} · ${x.method}</span>`;
      l.append(r);
    });
    v.append(l);
  }
  if (S.camOn) attachCam();
  if (S.verdict){
    const vd = document.querySelector('.verdict');
    if (vd && vd.scrollIntoView) vd.scrollIntoView({block: 'center'});
  }
}

function record(emp, method){
  const fromCam = S.lastFrame && Date.now() - S.lastFrame.at < 6000 ? S.lastFrame.data : null;
  const entry = {
    punch_id: 'p-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
    emp: emp.id, name: emp.name, kind: lastKind(emp.id), method,
    time: new Date().toLocaleTimeString('ar-EG', {hour:'2-digit', minute:'2-digit'}), at: Date.now()
  };
  S.log.push(entry); S.queue.push(entry); persist();
  S.verdict = {kind: entry.kind, text: (entry.kind === 'in' ? 'دخول ' : 'خروج ') + entry.time, who: emp.name + ' · ' + emp.code, photo: true, photoData: fromCam};
  beep(true);
  renderGate();
  return entry;
}
function lastKind(id){
  for (let i = S.log.length - 1; i >= 0; i--) if (S.log[i].emp === id) return S.log[i].kind === 'in' ? 'out' : 'in';
  return 'in';
}

async function doScan(){
  const val = (S.scan || '').trim();
  S.verdict = null;
  if (!val){ S.verdict = {kind:'no', text:'اكتب كود أو امسح كارد'}; return renderGate(); }
  const card = ROSTER.find(e => e.card.toLowerCase() === val.toLowerCase());
  if (card){
    if (S.lastCard && S.lastCard.id === card.id && Date.now() - S.lastCard.at < 10000){
      S.verdict = {kind:'no', text:'الكارد ده اتقرأ حالاً', who: card.name}; beep(false); return renderGate();
    }
    S.lastCard = {id: card.id, at: Date.now()};
    return record(card, 'كارد');
  }
  if (/^\d{6}$/.test(val)){
    for (const e of ROSTER){
      for (const off of [-1, 0, 1]){
        if (await totp(e.secret, STEP, S.offset + off * STEP) === val){
          const win = Math.floor(Date.now()/1000/STEP) + off;
          const key = e.id + ':' + win;
          if (S.used.includes(key)){ S.verdict = {kind:'no', text:'الكود ده اتستخدم قبل كده', who: e.name}; beep(false); return renderGate(); }
          S.used.push(key); if (S.used.length > 400) S.used = S.used.slice(-200);
          return record(e, 'كود الموبايل');
        }
      }
    }
  }
  S.verdict = {kind:'no', text:'مفيش تطابق'}; beep(false); renderGate();
}

function doPin(){
  const emp = ROSTER.find(e => e.code === (S.code || '').trim());
  if (!emp || emp.pin !== (S.pin || '').trim()){ S.verdict = {kind:'no', text:'رقم أو PIN غلط'}; beep(false); return renderGate(); }
  S.pin = ''; return record(emp, 'رقم + PIN');
}

/* ---------- camera ---------- */
function attachCam(){
  const vid = document.getElementById('cam');
  if (!vid || !stream) return;
  if (vid.srcObject !== stream){ vid.srcObject = stream; vid.play().catch(() => {}); }
  if (!scanTimer) scanLoop();
}
let stream = null, scanTimer = null, scanCanvas = null, lastScan = '';

async function startCam(){
  if (stream) return;
  const vid = document.getElementById('cam');
  if (!vid) return;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {facingMode: {ideal:'environment'}, width:{ideal:1280}, height:{ideal:720}}, audio: false
    });
    vid.srcObject = stream;
    await vid.play().catch(() => {});
    S.camOn = true;
    scanCanvas = scanCanvas || document.createElement('canvas');
    scanLoop();
  } catch (err){
    S.camOn = false;
    toast('مش قادر أفتح الكاميرا: ' + (err && err.name ? err.name : 'خطأ'));
    const w = document.getElementById('camWrap'); if (w) w.style.display = 'none';
  }
}
function stopCam(){
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = null;
  if (stream){ stream.getTracks().forEach(t => t.stop()); stream = null; }
  S.camOn = false;
  const w = document.getElementById('camWrap'); if (w) w.style.display = 'none';
  const v = document.querySelector('#view button'); if (v) v.textContent = 'افتح الكاميرا';
}
function scanLoop(){
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = setTimeout(async () => {
    const vid = document.getElementById('cam');
    if (!vid || !stream){ return; }
    try {
      if (vid.readyState >= 2 && vid.videoWidth){
        const side = Math.min(vid.videoWidth, vid.videoHeight);
        const out = 360;
        scanCanvas.width = out; scanCanvas.height = out;
        const ctx = scanCanvas.getContext('2d', {willReadFrequently: true});
        ctx.drawImage(vid, (vid.videoWidth - side)/2, (vid.videoHeight - side)/2, side, side, 0, 0, out, out);
        const pv = document.getElementById('camView');
        if (pv && pv.getContext){ const pctx = pv.getContext('2d'); pctx.drawImage(scanCanvas, 0, 0, pv.width, pv.height); }
        let text = null;
        if ('BarcodeDetector' in window){
          try {
            const det = new window.BarcodeDetector({formats:['qr_code']});
            const found = await det.detect(scanCanvas);
            if (found && found.length) text = found[0].rawValue;
          } catch {}
        }
        if (!text && typeof jsQR === 'function'){
          const img = ctx.getImageData(0, 0, out, out);
          const hit = jsQR(img.data, out, out, {inversionAttempts: 'dontInvert'});
          if (hit && hit.data) text = hit.data;
        }
        if (text && S.lastOk && text === S.lastOk.value && Date.now() - S.lastOk.at < 10000){
          /* same code still in front of the camera: don't re-judge it */
        } else if (text && text !== lastScan){
          lastScan = text;
          setTimeout(() => { lastScan = ''; }, 3000);
          try { S.lastFrame = {data: scanCanvas.toDataURL('image/jpeg', 0.72), at: Date.now()}; } catch {}
          S.scan = String(text).trim();
          const box = document.getElementById('scanIn'); if (box) box.value = S.scan;
          await doScan();
          if (S.verdict && (S.verdict.kind === 'in' || S.verdict.kind === 'out')) S.lastOk = {value: text, at: Date.now()};
        }
      }
    } catch (err){ /* keep the loop alive */ }
    scanLoop();
  }, 140);
}

/* ---------- router ---------- */
function render(){
  netChip();
  document.getElementById('navp').className = S.tab === 'phone' ? 'on' : '';
  document.getElementById('navg').className = S.tab === 'gate' ? 'on' : '';
  if (S.tab === 'gate') renderGate(); else renderPhone();
}
function route(){
  const h = location.hash === '#gate' ? 'gate' : 'phone';
  if (h !== S.tab){
    if (S.camOn) stopCam();
    S.tab = h; S.verdict = null;
  }
  render();
}
window.addEventListener('hashchange', route);
window.addEventListener('online', () => { netChip(); toast('النت رجع'); });
window.addEventListener('offline', () => { netChip(); toast('النت قطع — البوابة بتخزن البصمات'); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

/* live countdown on the phone view */
setInterval(() => {
  if (S.tab !== 'phone' || !S.enrolled) return;
  if (!document.getElementById('qrBox')) return;
  if (stepLeft() === STEP - 1 || !renderPhone._last || Date.now() - renderPhone._last > 950){
    renderPhone._last = Date.now();
    renderPhone();
  }
}, 1000);

route();

/* service worker: makes the page open with no connection */
if ('serviceWorker' in navigator){
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

window.__t = {S, doScan, doPin, totp, startCam, stopCam, render, ROSTER};

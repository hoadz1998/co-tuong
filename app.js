import { Board3D, NAMES } from './board3d.js';
const XQ = window.XQ, PZ = window.PUZZLES || [], $ = i => document.getElementById(i), KEY = 'co-tuong-1';
const HOW = ['đi từng ô, chỉ trong cung', 'đi chéo một ô, chỉ trong cung', 'đi chéo hai ô, không qua sông', 'đi hình chữ L, bị cản nếu có quân đứng sát', 'đi thẳng ngang dọc bao xa cũng được', 'đi như Xe, muốn ăn phải nhảy qua đúng một quân', 'tiến từng ô, qua sông được đi ngang'];
const WHY = { mate: 'Chiếu hết', stale: 'Hết nước đi', perp: 'Chiếu dai là thua', rep: 'Lặp lại thế cờ ba lần', long: '60 nước không ai ăn quân' };

// g: ván đang chơi. Lưu lại sau mỗi nước để mở lên là chơi tiếp
const fresh = () => ({ mode: 'may', level: 1, side: 0, moves: [], pz: -1, chu: 'han', am: 1, done: [], tilt: 1, over: null });
let g = fresh(), pos = new XQ.Position(), sel = null, legal = [], busy = false, job = 0, B, ac, worker, tipT;
const load = d => { try { const s = d && d.moves ? d : JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && Array.isArray(s.moves)) g = { ...fresh(), ...s }; } catch { } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch { } };
const startFen = () => g.mode === 'the' && PZ[g.pz] ? PZ[g.pz][1] : XQ.START;
const me = () => g.mode === 'the' ? 0 : g.side, left = () => PZ[g.pz][0] - Math.ceil(g.moves.length / 2);
const say = t => $('say').textContent = t;

function rebuild() {
  pos = new XQ.Position(startFen()); const caps = [], ok = []; for (const m of g.moves) { const c = pos.b[m >> 8]; if (!pos.make(m)) break; ok.push(m); if (c) caps.push(c); } g.moves = ok;
  if (B.flip !== me()) { B.flip = me(); B.drawBoard(); B.fit(); } B.sync(pos.b, caps); sel = null; B.show([], []); B.mark('tip'); marks(); info();
}
function marks() { const m = g.moves[g.moves.length - 1]; B.mark('last', m && [XQ.xy(m & 255), XQ.xy(m >> 8)]); B.mark('alarm', pos.checked() && [XQ.xy(pos.k[pos.side])]); }
function info() {
  const mine = pos.side === me(), P = g.mode === 'the';
  $('title').textContent = P ? `Thế cờ ${g.pz + 1}` : 'Cờ tướng'; $('who').textContent = P ? `Đỏ đi trước, hết trong ${PZ[g.pz][0]} nước` : `Mức ${XQ.LEVELS[g.level].name}, bạn cầm ${g.side ? 'Đen' : 'Đỏ'}`;
  $('turn').className = (pos.side ? 'den' : '') + (busy && !mine ? ' nghi' : ''); $('turnT').textContent = g.over ? 'Hết ván' : mine ? 'Lượt bạn' : P ? 'Đen đỡ' : 'Máy đang nghĩ';
  $('bUndo').disabled = g.moves.length <= (P ? 0 : g.side) || (P && busy); $('bHint').disabled = !!g.over || !mine || busy; $('viewT').textContent = g.tilt ? 'Thẳng' : 'Nghiêng';
}
function prompt() { if (g.over) return; const c = pos.checked(); say(g.mode === 'the' ? (c ? 'Bạn đang bị chiếu.' : `Còn ${left()} nước. Tìm nước chiếu.`) : c ? 'Bạn đang bị chiếu! Phải cứu Tướng.' : g.moves.length < 2 ? 'Chạm quân của bạn để xem nước đi.' : ''); }

// ---------- âm thanh: tiếng gỗ gõ
function knock(hard) {
  if (!g.am) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const t = ac.currentTime, o = ac.createOscillator(), v = ac.createGain(), n = ac.createBufferSource(), nv = ac.createGain(), f = ac.createBiquadFilter(), b = ac.createBuffer(1, 2200, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 260);
    o.frequency.setValueAtTime(hard ? 520 : 640, t); o.frequency.exponentialRampToValueAtTime(hard ? 120 : 210, t + .07); v.gain.setValueAtTime(hard ? .5 : .28, t); v.gain.exponentialRampToValueAtTime(.001, t + (hard ? .16 : .1)); f.type = 'bandpass'; f.frequency.value = hard ? 1500 : 2300; n.buffer = b; nv.gain.value = hard ? .8 : .45; o.connect(v).connect(ac.destination); n.connect(f).connect(nv).connect(ac.destination); o.start(t); o.stop(t + .2); n.start(t); } catch { }
  if (hard && navigator.vibrate) try { navigator.vibrate(18); } catch { }
}

// ---------- đi quân
function choose(x, y) {
  const q = XQ.sq(x, y), v = pos.b[q]; if (sel && sel[0] === x && sel[1] === y) return drop(); if (sel) B.lift(...sel, false); sel = [x, y]; B.lift(x, y, true); B.mark('tip');
  legal = pos.moves().filter(m => (m & 255) === q); const e = [], c = []; for (const m of legal) (pos.b[m >> 8] ? c : e).push(XQ.xy(m >> 8)); B.show(e, c);
  const t = v & 7; say(`${NAMES[t]}: ${legal.length ? HOW[t] : pos.checked() ? 'không cứu được Tướng lúc này' : 'chưa có nước đi nào'}.`);
}
function drop() { if (sel) B.lift(...sel, false); sel = null; B.show([], []); prompt(); }
function play(m, then) {
  const a = XQ.xy(m & 255), b = XQ.xy(m >> 8), hit = !!pos.b[m >> 8]; if (!pos.make(m)) return false; g.moves.push(m); save(); sel = null; busy = true; B.show([], []); B.mark('tip'); B.mark('alarm'); B.mark('last', [a, b]); info();
  B.move(...a, ...b, () => { knock(hit); marks(); then && then(); }); return true;
}
function tap(x, y) {
  if (busy || g.over || pos.side !== me()) return; const v = pos.b[XQ.sq(x, y)]; if (v && (v >> 4) === me()) return choose(x, y); if (!sel) return;
  const m = legal.find(k => k >> 8 === XQ.sq(x, y)); if (!m) { if (v || pos.checked()) say(pos.checked() ? 'Nước đó không cứu được Tướng.' : 'Quân này không đi tới đó được.'); else drop(); return; }
  g.mode === 'the' ? solve(m) : play(m, after);
}
function after() { // sau mỗi nước trong ván với máy
  busy = false; const r = pos.result(); if (r) return finish(r); if (pos.side !== me()) return ask(); prompt(); info();
  if (!pos.checked() && g.moves.length > 1) { const l = g.moves[g.moves.length - 1], c = pos.hist[pos.hist.length - 1].cap; say(c ? `Máy ăn ${NAMES[c & 7]} của bạn.` : g.moves.length < 4 ? `Máy đi ${NAMES[pos.b[l >> 8] & 7]}. Tới lượt bạn.` : ''); }
}
function brain(kind, cb) { // máy nghĩ ở luồng riêng để màn hình không đứng
  const id = ++job, t0 = Date.now(), done = m => { if (id !== job) return; setTimeout(() => id === job && cb(m), Math.max(0, (kind === 'hint' ? 0 : 420) - (Date.now() - t0))); }, local = () => setTimeout(() => { if (id === job) done((kind === 'hint' ? XQ.hint(pos) : XQ.think(pos, g.level)).m); }, 60);
  if (worker === undefined) try { worker = new Worker('engine.js'); } catch { worker = null; } if (!worker) return local();
  worker.onmessage = e => e.data.id === id && done(e.data.m); worker.onerror = e => { e.preventDefault && e.preventDefault(); worker = null; local(); }; worker.postMessage({ id, kind, fen: startFen(), moves: g.moves, level: g.level });
}
function ask() { busy = true; info(); brain('go', m => { busy = false; m ? play(m, after) : after(); }); }
function finish(r) {
  g.over = r; save(); busy = false; info(); const w = r.win === me(); say(''); $('kqH').textContent = r.win < 0 ? 'Hòa cờ' : w ? 'Bạn thắng!' : 'Máy thắng'; const up = w && g.level < 5;
  $('kqP').textContent = `${WHY[r.why]}, sau ${Math.ceil(g.moves.length / 2)} nước ở mức ${XQ.LEVELS[g.level].name}.${up ? ` Thử lên mức ${XQ.LEVELS[g.level + 1].name} nhé.` : ''}`; $('again').textContent = up ? `Chơi mức ${XQ.LEVELS[g.level + 1].name}` : 'Chơi ván nữa'; $('again').onclick = () => { $('dEnd').close(); begin({ level: g.level + (up ? 1 : 0) }); }; setTimeout(() => g.over && !document.querySelector('dialog[open]') && $('dEnd').showModal(), 900);
}

// ---------- cờ thế
function solve(m) {
  const n = left(), t = NAMES[pos.b[m & 255] & 7]; play(m, () => {
    if (pos.checked() && XQ.defend(pos, n - 1)) { if (!pos.moves().length) return solved(); const d = XQ.bestDefence(pos, n - 1); setTimeout(() => play(d, () => { busy = false; info(); say(`Đúng rồi. Còn ${left()} nước nữa.`); }), 260); }
    else { const c = pos.checked(); setTimeout(() => { pos.undo(); g.moves.pop(); save(); busy = false; rebuild(); say(c ? `${t} chiếu được nhưng Đen còn đường thoát. Thử nước khác.` : 'Nước đó chưa chiếu. Thử nước khác.'); }, 650); }
  });
}
function solved() {
  if (!g.done.includes(g.pz)) g.done.push(g.pz); g.over = { win: 0, why: 'mate' }; busy = false; save(); info(); say(''); const nx = PZ.findIndex((_, i) => i > g.pz && !g.done.includes(i)); $('kqH').textContent = 'Chiếu hết!'; $('kqP').textContent = `Bạn đã giải ${g.done.length} trên ${PZ.length} thế.`; $('again').textContent = nx < 0 ? 'Chọn thế khác' : 'Thế tiếp theo';
  $('again').onclick = () => { $('dEnd').close(); nx < 0 ? openPz() : begin({ mode: 'the', pz: nx }); }; setTimeout(() => g.over && !document.querySelector('dialog[open]') && $('dEnd').showModal(), 800);
}
function begin(o) { job++; busy = false; g = { ...g, mode: 'may', pz: -1, ...o, moves: [], over: null }; save(); rebuild(); prompt(); if (pos.side !== me()) ask(); }
function undo() {
  if (!g.moves.length) return; job++; busy = false; g.over = null; pos = null; if (g.mode === 'the') g.moves.splice(-(g.moves.length % 2 || 2)); else { const mine = (g.moves.length % 2) !== g.side; g.moves.splice(mine ? -1 : -2); } save(); rebuild(); prompt(); if (pos.side !== me()) ask();
}
function hint() {
  if (busy || g.over) return; if (sel) drop(); const show = m => { if (!m) return; B.mark('tip', [XQ.xy(m >> 8), XQ.xy(m & 255)]); say(`Thử đi ${NAMES[pos.b[m & 255] & 7]} tới vòng xanh.`); };
  if (g.mode === 'the') return show(XQ.mateIn(pos, left())[0]); busy = true; info(); say('Đang tìm nước hay…'); brain('hint', m => { busy = false; info(); show(m); });
}

// ---------- bảng chọn
function openNew() { $('lv').innerHTML = XQ.LEVELS.map((l, i) => `<label><input type="radio" name="lv" id="lv${i}" value="${i}"${i === g.level ? ' checked' : ''}><span>${l.name}<small>${l.note}</small></span></label>`).join(''); $('s' + g.side).checked = true; $(g.chu === 'viet' ? 'cViet' : 'cHan').checked = true; $('a' + (g.am ? 1 : 0)).checked = true; $('dNew').showModal(); }
function openPz() { $('pzs').innerHTML = [1, 2, 3].map(n => { const l = PZ.map((p, i) => [p, i]).filter(([p]) => p[0] === n); return l.length ? `<h3>Chiếu hết trong ${n} nước</h3><div class="pz">${l.map(([, i]) => `<button data-i="${i}"${g.done.includes(i) ? ' class="ok"' : ''}>${i + 1}</button>`).join('')}</div>` : ''; }).join(''); $('dPz').showModal(); }
const val = n => document.querySelector(`input[name=${n}]:checked`).value;
$('bNew').onclick = openNew; $('bPz').onclick = openPz; $('bUndo').onclick = undo; $('bHint').onclick = hint; $('bView').onclick = () => { g.tilt ^= 1; save(); B.setTilt(g.tilt); info(); };
$('start').onclick = () => { $('dNew').close(); begin({ level: +val('lv'), side: +val('side') }); };
document.querySelectorAll('[name=chu]').forEach(e => e.onchange = () => { g.chu = B.letters = val('chu'); save(); B.drawPieces(); }); document.querySelectorAll('[name=am]').forEach(e => e.onchange = () => { g.am = +val('am'); save(); knock(false); });
$('pzs').onclick = e => { const b = e.target.closest('button'); if (b) { $('dPz').close(); begin({ mode: 'the', pz: +b.dataset.i }); } };
document.querySelectorAll('dialog').forEach(d => d.onclick = e => { if (e.target === d || e.target.closest('[data-x]')) d.close(); });

// ---------- khởi động
function area() { const W = innerWidth, H = innerHeight, h = document.querySelector('header').getBoundingClientRect(), f = document.querySelector('footer').getBoundingClientRect(), side = matchMedia('(orientation:landscape) and (max-height:520px)').matches; return side ? { W, H, l: h.right, t: 8, r: f.left - 6, b: H - 8 } : { W, H, l: 5, t: h.bottom + 2, r: W - 5, b: f.top - 2 }; }
async function boot(d) {
  load(d); try { B = new Board3D($('c')); } catch { say('Máy này chưa bật được đồ họa 3D nên không hiện được bàn cờ.'); return; }
  B.tilt = B.tiltNow = g.tilt; B.letters = g.chu; B.flip = me(); info(); B.resize(area()); await B.ready(); rebuild(); prompt(); if (g.over) say('Ván đã xong. Bấm Ván mới để chơi tiếp.'); else if (pos.side !== me()) g.mode === 'the' ? undo() : ask();
  let wide = B.wide; addEventListener('resize', () => { B.resize(area()); if (wide !== B.wide) { wide = B.wide; if (!busy) rebuild(); } });
  let dn = null; $('c').addEventListener('pointerdown', e => dn = [e.clientX, e.clientY]); $('c').addEventListener('pointerup', e => { if (!dn || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 22) return; const p = B.hit(e.clientX, e.clientY); p ? tap(...p) : sel && drop(); });
  (function loop() { B.frame(); requestAnimationFrame(loop); })(); window.__co = { get g() { return g; }, get pos() { return pos; }, get busy() { return busy; }, B, tap, desk, icon }; desk();
}
// ---------- app riêng trên máy tính: cài từ app Claude trên máy, có cửa sổ, biểu tượng Dock và menu riêng
async function icon(S = 512) { // biểu tượng app: một quân Soái gỗ trên ô gỗ tối
  try { await document.fonts.load('700 180px QuanCo'); } catch { }
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.scale(S / 512, S / 512); const m = 50, s = 412, R = 148, cx = 256, cy = 250;
  x.save(); x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 20; x.shadowOffsetY = 8; x.beginPath(); x.roundRect(m, m, s, s, 92); const bg = x.createLinearGradient(0, m, 0, m + s); bg.addColorStop(0, '#80482a'); bg.addColorStop(1, '#341a0c'); x.fillStyle = bg; x.fill(); x.restore();
  x.save(); x.beginPath(); x.roundRect(m, m, s, s, 92); x.clip(); x.strokeStyle = 'rgba(255,214,160,.14)'; x.lineWidth = 4; for (let i = 1; i < 5; i++) { const p = m + i * s / 5; x.beginPath(); x.moveTo(p, m); x.lineTo(p, m + s); x.moveTo(m, p); x.lineTo(m + s, p); x.stroke(); } x.restore();
  x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 22; x.shadowOffsetY = 14; x.beginPath(); x.arc(cx, cy + 18, R, 0, 7); x.fillStyle = '#8a5428'; x.fill(); x.restore();
  const top = x.createRadialGradient(cx - 50, cy - 60, 20, cx, cy, R); top.addColorStop(0, '#fbe6bd'); top.addColorStop(1, '#d8a462'); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fillStyle = top; x.fill();
  x.strokeStyle = '#b3301a'; x.lineWidth = 8; x.beginPath(); x.arc(cx, cy, R * .82, 0, 7); x.stroke();
  x.fillStyle = '#ad2913'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${R * 1.12 | 0}px QuanCo, serif`; x.fillText('帥', cx, cy + 6);
  return c.toDataURL('image/png');
}
async function desk() {
  const d = window.claude && window.claude.use ? await window.claude.use('desktop').catch(() => null) : null; if (!d) return;
  if (d.window) { // đang chạy trong cửa sổ app riêng
    icon().then(u => d.app.dock.setIcon(u)).catch(() => { });
    d.window.setOptions({ titleBarStyle: 'hiddenInset', width: 1120, height: 800, minWidth: 420, minHeight: 600, backgroundColor: '#1d0f08' }).then(r => { if (r.applied === 'now' && !r.reloading) { document.documentElement.classList.add('desk'); B.resize(area()); } }).catch(() => { });
    const go = f => () => { if (!document.querySelector('dialog[open]')) f(); }, ok = id => () => !$(id).disabled && $(id).click();
    const ván = { label: 'Ván cờ', submenu: [{ label: 'Ván mới', accelerator: 'CmdOrCtrl+N', click: go(openNew) }, { label: 'Đi lại', accelerator: 'CmdOrCtrl+Z', click: go(ok('bUndo')) }, { label: 'Gợi ý', accelerator: 'CmdOrCtrl+G', click: go(ok('bHint')) }, { type: 'separator' }, { label: 'Cờ thế', accelerator: 'CmdOrCtrl+T', click: go(openPz) }, { label: 'Đổi góc nhìn', accelerator: 'CmdOrCtrl+D', click: go(ok('bView')) }] };
    d.Menu.setApplicationMenu([ván, { label: 'Cửa sổ', submenu: [{ role: 'togglefullscreen' }, { role: 'minimize' }] }]).catch(() => d.Menu.setApplicationMenu([ván]).catch(() => { }));
    return;
  }
  if (!d.install) return; const b = $('bApp'); // trong app Claude trên máy: hiện nút cài
  const offer = st => { const open = st === 'installed' && d.install.open; b.hidden = !(open || st === 'available'); b.textContent = open ? 'Mở app cờ tướng' : 'Cài thành app trên máy'; b.dataset.s = open ? 'open' : 'req'; if (B) B.resize(area()); };
  const MENU = 'Cách khác: bấm nút ··· cạnh tên trang ở trên cùng, chọn Install as app (Cài thành app).';
  const TELL = { installed: 'Đã cài. Tìm app “Cờ tướng gỗ 3D” bằng Spotlight (⌘ Space) hoặc Launchpad.', opened: 'Đã mở app cờ tướng.', cancelled: 'Bạn đã bấm huỷ, chưa cài.', unavailable: 'App Claude chưa cho cài từ chỗ này. ' + MENU, failed: 'Cài chưa được. ' + MENU };
  b.addEventListener('click', () => {
    let done = false; const n = b.n = (b.n || 0) + 1; say('Đang mở hộp cài của Claude…'); setTimeout(() => { if (!done && n === b.n) say('Chưa thấy hộp cài hiện lên. ' + MENU); }, 8000);
    let p; try { p = b.dataset.s === 'open' ? d.install.open() : d.install.request(); } catch (e) { p = Promise.reject(e); }
    Promise.resolve(p).then(r => { done = true; say(TELL[r] || `Claude trả lời: ${r}. ${MENU}`); if (r === 'installed') offer('installed'); },
      e => { done = true; say(`Cài chưa được (${String(e && e.message || e).split(':')[0].slice(0, 40)}). ${MENU}`); });
  });
  offer(await d.install.state().catch(() => 'unavailable'));
}
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => g); hot && hot.ready ? hot.ready(boot) : boot(hot && hot.data);

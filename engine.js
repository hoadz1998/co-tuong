// Luật cờ tướng + máy tính cờ. Dùng chung cho trang (window.XQ), Web Worker và Node.
(function (root) {
  'use strict';
  // Ô cờ nằm trong lưới 16x16: hàng 3..12, cột 3..11. Đỏ ở dưới (hàng 12), đen ở trên (hàng 3).
  // Quân: đỏ = 8 + loại, đen = 16 + loại. Loại: 0 Tướng 1 Sĩ 2 Tượng 3 Mã 4 Xe 5 Pháo 6 Tốt
  const START = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w';
  const CH = 'kabnrcp', KD = [-16, -1, 1, 16], AD = [-17, -15, 15, 17];
  const ND = [[-33, -31], [-18, 14], [-14, 18], [31, 33]], NCD = [[-33, -18], [-31, -14], [14, 31], [18, 33]];
  const IN = new Uint8Array(256), FORT = new Uint8Array(256);
  for (let r = 3; r < 13; r++) for (let c = 3; c < 12; c++) { IN[r * 16 + c] = 1; if (c > 5 && c < 9 && (r < 6 || r > 9)) FORT[r * 16 + c] = 1; }
  const MATE = 10000, WIN = 9000, BAN = 9500;

  // Giá trị quân theo vị trí, nhìn từ phía đỏ (hàng đầu là hàng đáy của đen)
  const half = rows => rows.map(r => [...r, ...r.slice(0, 4).reverse()]);
  const T = [
    half([[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,-30,-30],[0,0,0,-15,-10],[0,0,0,5,20]]),
    half([[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,125,0],[0,0,0,0,135],[0,0,0,130,0]]),
    half([[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,120,0,0],[0,0,0,0,0],[115,0,0,0,138],[0,0,0,0,0],[0,0,130,0,0]]),
    half([[260,265,270,275,265],[265,280,305,285,270],[270,290,295,310,300],[285,310,305,315,310],[280,305,308,315,318],[278,298,305,312,315],[275,285,298,295,300],[270,280,285,288,290],[262,270,280,282,255],[255,262,270,272,265]]),
    half([[618,620,618,628,626],[620,630,625,645,650],[618,622,620,628,630],[620,632,628,635,638],[622,628,628,636,638],[622,630,626,634,636],[614,620,616,628,630],[608,618,612,626,622],[602,616,614,628,610],[596,612,608,624,606]]),
    half([[305,305,300,293,290],[302,302,300,295,293],[300,300,298,294,298],[298,302,302,302,308],[298,300,302,303,310],[297,298,302,300,308],[298,298,300,299,305],[299,300,305,303,308],[298,299,301,301,301],[297,297,299,301,300]]),
    half([[35,38,42,48,50],[92,102,118,135,145],[92,102,115,130,138],[88,98,108,116,120],[72,82,88,96,98],[44,0,52,0,56],[40,0,44,0,48],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0]]),
  ];
  const PST = Array.from({ length: 24 }, () => new Int16Array(256));
  for (let t = 0; t < 7; t++) for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) {
    PST[8 + t][(r + 3) * 16 + c + 3] = T[t][r][c];
    PST[16 + t][(12 - r) * 16 + c + 3] = T[t][r][c];
  }
  let seed = 20261220; const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const Z1 = Array.from({ length: 24 }, () => Int32Array.from({ length: 256 }, rnd)), Z2 = Array.from({ length: 24 }, () => Int32Array.from({ length: 256 }, rnd));
  const ZS1 = rnd(), ZS2 = rnd();

  class Position {
    constructor(fen) { this.load(fen || START); }
    load(fen) {
      this.b = new Uint8Array(256); this.side = 0; this.v = [0, 0]; this.k = [0, 0]; this.h1 = this.h2 = 0; this.hist = []; this.ply = 0;
      const [rows, s] = fen.split(' ');
      rows.split('/').forEach((row, r) => { let c = 0; for (const x of row) { if (x > '0' && x <= '9') { c += +x; continue; }
        const t = CH.indexOf(x.toLowerCase()); this.put((r + 3) * 16 + 3 + c, (x === x.toLowerCase() ? 16 : 8) + t); c++; } });
      if (s === 'b') this.flip();
      this.hist.push({ m: 0, cap: 0, h1: 0, h2: 0, chk: this.inCheck() });
      return this;
    }
    fen() { let o = []; for (let r = 3; r < 13; r++) { let s = '', e = 0; for (let c = 3; c < 12; c++) { const p = this.b[r * 16 + c]; if (!p) { e++; continue; } if (e) s += e; e = 0; s += p < 16 ? CH[p - 8].toUpperCase() : CH[p - 16]; } o.push(s + (e || '')); } return o.join('/') + (this.side ? ' b' : ' w'); }
    put(q, p) { this.b[q] = p; const s = p >> 4; this.v[s] += PST[p][q]; this.h1 ^= Z1[p][q]; this.h2 ^= Z2[p][q]; if ((p & 7) === 0) this.k[s] = q; }
    take(q, p) { this.b[q] = 0; this.v[p >> 4] -= PST[p][q]; this.h1 ^= Z1[p][q]; this.h2 ^= Z2[p][q]; }
    flip() { this.side ^= 1; this.h1 ^= ZS1; this.h2 ^= ZS2; }
    // Đi một nước; trả về false (và hoàn lại) nếu tướng mình còn bị chiếu
    make(m) {
      const a = m & 255, d = m >> 8, p = this.b[a], cap = this.b[d], h1 = this.h1, h2 = this.h2;
      if (cap) this.take(d, cap); this.take(a, p); this.put(d, p);
      if (this.inCheck()) { this.take(d, p); this.put(a, p); if (cap) this.put(d, cap); return false; }
      this.flip(); this.ply++; this.hist.push({ m, cap, h1, h2, chk: this.inCheck() }); return true;
    }
    undo() { const { m, cap } = this.hist.pop(), a = m & 255, d = m >> 8, p = this.b[d]; this.ply--; this.flip(); this.take(d, p); this.put(a, p); if (cap) this.put(d, cap); return m; }
    nullMove() { const { h1, h2 } = this; this.flip(); this.ply++; this.hist.push({ m: 0, cap: 0, h1, h2, chk: false }); }
    undoNull() { this.hist.pop(); this.ply--; this.flip(); }
    checked() { return this.hist[this.hist.length - 1].chk; }
    inCheck() { // tướng của bên sắp đi (this.side) có đang bị chiếu không
      const b = this.b, s = this.side, q = this.k[s], o = 16 - s * 8;
      if (b[q - 16 + (s << 5)] === o + 6 || b[q - 1] === o + 6 || b[q + 1] === o + 6) return true;
      for (let i = 0; i < 4; i++) if (!b[q + AD[i]]) { if (b[q + NCD[i][0]] === o + 3 || b[q + NCD[i][1]] === o + 3) return true; }
      for (let i = 0; i < 4; i++) { const d = KD[i]; let x = q + d; while (IN[x] && !b[x]) x += d; if (!IN[x]) continue; if (b[x] === o + 4 || b[x] === o) return true; x += d; while (IN[x] && !b[x]) x += d; if (IN[x] && b[x] === o + 5) return true; }
      return false;
    }
    gen(list, capsOnly) { // sinh nước giả hợp lệ vào list, trả về số nước
      const b = this.b, s = this.side, me = 8 + s * 8, op = 16 - s * 8; let n = 0;
      const add = (a, d) => { const c = b[d]; if (c ? (c & op) : !capsOnly) list[n++] = a | d << 8; };
      for (let r = 3; r < 13; r++) for (let a = r * 16 + 3, e = a + 9; a < e; a++) {
        const p = b[a]; if (!(p & me)) continue;
        switch (p - me) {
          case 0: for (const d of KD) if (FORT[a + d]) add(a, a + d); break;
          case 1: for (const d of AD) if (FORT[a + d]) add(a, a + d); break;
          case 2: for (const d of AD) { const x = a + d; if (IN[x] && !b[x] && IN[x + d] && !((a ^ (x + d)) & 128)) add(a, x + d); } break;
          case 3: for (let i = 0; i < 4; i++) if (!b[a + KD[i]]) for (const d of ND[i]) if (IN[a + d]) add(a, a + d); break;
          case 4: for (const d of KD) { let x = a + d; while (IN[x]) { if (b[x]) { if (b[x] & op) add(a, x); break; } if (!capsOnly) list[n++] = a | x << 8; x += d; } } break;
          case 5: for (const d of KD) { let x = a + d; while (IN[x] && !b[x]) { if (!capsOnly) list[n++] = a | x << 8; x += d; } if (!IN[x]) continue; x += d; while (IN[x] && !b[x]) x += d; if (IN[x] && (b[x] & op)) list[n++] = a | x << 8; } break;
          case 6: { const f = a - 16 + (s << 5); if (IN[f]) add(a, f); if ((a & 128) === s << 7) { if (IN[a - 1]) add(a, a - 1); if (IN[a + 1]) add(a, a + 1); } }
        }
      }
      return n;
    }
    moves() { const l = [], n = this.gen(l), o = []; for (let i = 0; i < n; i++) if (this.make(l[i])) { this.undo(); o.push(l[i]); } return o; }
    // 0 chưa lặp; bit 2: mình chiếu dai; bit 4: đối phương chiếu dai
    rep(times) {
      const h = this.hist; let self = false, mine = true, theirs = true;
      for (let i = h.length - 1; i > 0 && h[i].m && !h[i].cap; i--) { if (self) { mine = mine && h[i].chk; if (h[i].h1 === this.h1 && h[i].h2 === this.h2 && --times === 0) return 1 + (mine ? 2 : 0) + (theirs ? 4 : 0); } else theirs = theirs && h[i].chk; self = !self; }
      return 0;
    }
    quiet() { let n = 0; for (let i = this.hist.length - 1; i > 0 && !this.hist[i].cap; i--) n++; return n; }
    eval() { return this.v[this.side] - this.v[this.side ^ 1] + 4; }
    heavy(s) { return this.v[s] > 520; }
    // Kết quả ván: null | {win:0|1|-1, why}
    result() {
      if (!this.moves().length) return { win: this.side ^ 1, why: this.checked() ? 'mate' : 'stale' };
      const r = this.rep(2); if (r) { const me = r & 2, op = r & 4; if (me && !op) return { win: this.side ^ 1, why: 'perp' }; if (op && !me) return { win: this.side, why: 'perp' }; return { win: -1, why: 'rep' }; }
      if (this.quiet() >= 120) return { win: -1, why: 'long' };
      return null;
    }
  }

  // ---------- Tìm nước
  const TB = 20, TN = 1 << TB, TM = TN - 1; let tt = null;
  const newTT = () => ({ k: new Int32Array(TN), m: new Int32Array(TN), v: new Int16Array(TN), d: new Int8Array(TN), f: new Uint8Array(TN) });
  class Search {
    constructor(pos) { this.p = pos; this.hist = new Int32Array(65536); this.kill = new Int32Array(256); this.ml = Array.from({ length: 80 }, () => new Int32Array(140)); this.sc = Array.from({ length: 80 }, () => new Int32Array(140)); this.nodes = 0; this.stop = false; this.end = Infinity; if (!tt) tt = newTT(); }
    tick() { if ((++this.nodes & 2047) === 0 && Date.now() > this.end) this.stop = true; }
    pick(i, n, l, s) { let b = i; for (let j = i + 1; j < n; j++) if (s[j] > s[b]) b = j; const m = l[b], v = s[b]; l[b] = l[i]; s[b] = s[i]; l[i] = m; s[i] = v; return m; }
    quies(al, be, d) {
      this.tick(); const p = this.p; if (this.stop) return 0; if (d > 60) return p.eval();
      const r = p.rep(1); if (r) return this.repv(r, d);
      const chk = p.checked(); let best = -MATE;
      if (!chk) { best = p.eval(); if (best >= be) return best; if (best > al) al = best; }
      const l = this.ml[d], s = this.sc[d], n = p.gen(l, !chk), b = p.b;
      for (let i = 0; i < n; i++) { const c = b[l[i] >> 8]; s[i] = c ? 1e6 + PST[c][l[i] >> 8] * 16 - PST[b[l[i] & 255]][l[i] & 255] : this.hist[l[i]]; }
      for (let i = 0; i < n; i++) { const m = this.pick(i, n, l, s); if (!p.make(m)) continue; const v = -this.quies(-be, -al, d + 1); p.undo(); if (this.stop) return 0; if (v > best) { best = v; if (v >= be) return v; if (v > al) al = v; } }
      return best === -MATE ? d - MATE : best;
    }
    repv(r, d) { const v = (r & 2 ? d - BAN : 0) + (r & 4 ? BAN - d : 0); return v || (d & 1 ? 12 : -12); }
    ab(al, be, depth, d, noNull) {
      const p = this.p; if (depth <= 0) return this.quies(al, be, d);
      this.tick(); if (this.stop) return 0; if (d > 60) return p.eval();
      const r = p.rep(1); if (r) return this.repv(r, d);
      if (MATE - d <= al) return al;
      const ix = p.h1 & TM; let hm = 0;
      if (tt.k[ix] === p.h2 && tt.f[ix]) { hm = tt.m[ix]; if (tt.d[ix] >= depth) { let v = tt.v[ix]; if (v > WIN) v -= d; else if (v < -WIN) v += d; const f = tt.f[ix]; if (f === 1 || (f === 2 && v >= be) || (f === 3 && v <= al)) return v; } }
      const chk = p.checked();
      if (!noNull && !chk && depth >= 3 && be < WIN && p.heavy(p.side) && p.eval() >= be) { p.nullMove(); const v = -this.ab(-be, 1 - be, depth - 3, d + 1, true); p.undoNull(); if (this.stop) return 0; if (v >= be) return v; }
      const l = this.ml[d], s = this.sc[d], n = p.gen(l, false), b = p.b, k1 = this.kill[d * 2], k2 = this.kill[d * 2 + 1];
      for (let i = 0; i < n; i++) { const m = l[i], c = b[m >> 8]; s[i] = m === hm ? 2e9 : c ? 1e9 + PST[c][m >> 8] * 64 - PST[b[m & 255]][m & 255] : m === k1 ? 9e8 : m === k2 ? 8.9e8 : this.hist[m]; }
      let best = -MATE, bm = 0, f = 3, cnt = 0;
      for (let i = 0; i < n; i++) {
        const m = this.pick(i, n, l, s), cap = b[m >> 8]; if (!p.make(m)) continue; cnt++;
        const g = p.checked(), nd = depth - 1 + (g ? 1 : 0); let v;
        if (cnt === 1) v = -this.ab(-be, -al, nd, d + 1);
        else { const red = cnt > 4 && depth >= 3 && !cap && !chk && !g ? (cnt > 14 && depth > 4 ? 2 : 1) : 0; v = -this.ab(-al - 1, -al, nd - red, d + 1); if (red && v > al) v = -this.ab(-al - 1, -al, nd, d + 1); if (v > al && v < be) v = -this.ab(-be, -al, nd, d + 1); }
        p.undo(); if (this.stop) return 0;
        if (v > best) { best = v; if (v >= be) { f = 2; bm = m; break; } if (v > al) { al = v; f = 1; bm = m; } }
      }
      if (!cnt) return d - MATE;
      if (bm && !b[bm >> 8]) { this.hist[bm] += depth * depth; if (this.hist[bm] > 5e8) for (let i = 0; i < 65536; i++) this.hist[i] >>= 2; if (this.kill[d * 2] !== bm) { this.kill[d * 2 + 1] = this.kill[d * 2]; this.kill[d * 2] = bm; } }
      tt.k[ix] = p.h2; tt.m[ix] = bm || hm; tt.d[ix] = depth; tt.f[ix] = f; tt.v[ix] = best > WIN ? best + d : best < -WIN ? best - d : best;
      return best;
    }
    // Các nước ở gốc, bỏ nước dẫn tới lặp thế lần nữa vì chiếu dai
    rootMoves() { const p = this.p, o = p.moves().filter(m => { p.make(m); const r = p.rep(2); p.undo(); return !(r & 4); }); return o.length ? o : p.moves(); }
    think(ms, maxDepth = 40) {
      const p = this.p, t0 = Date.now(); let ms0 = this.rootMoves(), best = ms0[0], val = 0, dep = 0; this.end = t0 + ms; if (ms0.length < 2) return { m: best, v: p.eval(), depth: 0 };
      for (let d = 1; d <= maxDepth; d++) {
        let al = -MATE, bm = 0; const o = [];
        for (let i = 0; i < ms0.length; i++) { const m = ms0[i]; p.make(m); const e = p.checked() ? 1 : 0; let v = i ? -this.ab(-al - 1, -al, d - 1 + e, 1) : -this.ab(-MATE, -al, d - 1 + e, 1); if (i && v > al && !this.stop) v = -this.ab(-MATE, -al, d - 1 + e, 1); p.undo(); if (this.stop) break; if (v > al) { al = v; bm = m; o.unshift(m); } else o.push(m); }
        if (bm) { best = bm; val = al; } if (this.stop) break; dep = d; ms0 = o; if (Math.abs(al) > WIN || Date.now() - t0 > ms * .6) break;
      }
      return { m: best, v: val, depth: dep, nodes: this.nodes };
    }
    // Chấm riêng từng nước rồi cộng nhiễu: dùng cho các mức dễ
    noisy(depth, noise, q) {
      const p = this.p; let best = 0, bv = -1e9; const g = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.63;
      for (const m of this.rootMoves()) { p.make(m); const v = depth > 1 ? -this.ab(-MATE, MATE, depth - 1, 1) : q ? -this.quies(-MATE, MATE, 1) : -p.eval(); const w = v + g() * noise; p.undo(); if (w > bv) { bv = w; best = m; } }
      return { m: best, v: bv };
    }
  }
  const LEVELS = [
    { name: 'Tập đi', note: 'Hay bỏ sót quân, dành cho ván đầu tiên', go: s => s.noisy(1, 120, false) },
    { name: 'Dễ', note: 'Biết ăn quân nhưng còn sơ hở', go: s => s.noisy(1, 70, true) },
    { name: 'Vừa', note: 'Ít cho không quân, thỉnh thoảng đi dở', go: s => s.noisy(2, 35, true) },
    { name: 'Khá', note: 'Nhìn trước vài nước', go: s => s.noisy(3, 10, true) },
    { name: 'Khó', note: 'Tính sâu, phạt ngay khi bạn sơ hở', go: s => s.think(700) },
    { name: 'Cao thủ', note: 'Nghĩ lâu hơn, đánh hết sức', go: s => s.think(2600) },
  ];
  const think = (pos, level) => LEVELS[level].go(new Search(pos));
  const hint = pos => new Search(pos).think(900);

  // ---------- Giải cờ thế: bên công chiếu liên tục, hết trong tối đa n nước
  function mateIn(p, n) { // trả về các nước đầu dẫn tới chiếu hết trong <= n
    const win = []; for (const m of p.moves()) { p.make(m); if (p.checked() && defend(p, n - 1)) win.push(m); p.undo(); } return win;
  }
  function defend(p, n) { const l = p.moves(); if (!l.length) return true; if (n <= 0) return false; for (const m of l) { p.make(m); const ok = attack(p, n); p.undo(); if (!ok) return false; } return true; }
  function attack(p, n) { for (const m of p.moves()) { p.make(m); const ok = p.checked() && defend(p, n - 1); p.undo(); if (ok) return true; } return false; }
  // Nước chống dai nhất của bên thủ
  function bestDefence(p, n) { const l = p.moves(); let best = l[0], bd = -1; for (const m of l) { p.make(m); let d = 1; while (d <= n && !attack(p, d)) d++; p.undo(); if (d > bd) { bd = d; best = m; } } return best; }

  root.XQ = { Position, Search, LEVELS, START, think, hint, mateIn, defend, bestDefence, xy: q => [(q & 15) - 3, (q >> 4) - 3], sq: (x, y) => (y + 3) * 16 + x + 3 };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.XQ;
  // Chạy trong Web Worker
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) root.onmessage = e => {
    const { id, fen, moves, level, kind } = e.data, p = new Position(fen); for (const m of moves) p.make(m);
    const r = kind === 'hint' ? hint(p) : think(p, level); root.postMessage({ id, m: r.m, v: r.v, depth: r.depth });
  };
})(typeof self !== 'undefined' ? self : globalThis);

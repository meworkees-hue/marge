/* Pen strokes: how they are drawn, shrunk and packed.
   A stroke is {t:'pen'|'hl', c:'#rrggbb', w:width, p:[[x,y,pressure]…]}; the page is always 1000 units wide.
   A text box is {t:'txt', x, y, s:size, c, v:text}. */
const Ink = (() => {
  // Drops points that don't change the shape (Ramer-Douglas-Peucker, pressure included).
  function simplify(pts, tol) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop(), A = pts[a], B = pts[b];
      const dx = B[0] - A[0], dy = B[1] - A[1], len = dx * dx + dy * dy;
      let worst = 0, at = -1;
      for (let i = a + 1; i < b; i++) {
        const P = pts[i];
        const t = len ? Math.max(0, Math.min(1, ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / len)) : 0;
        const off = Math.hypot(P[0] - A[0] - t * dx, P[1] - A[1] - t * dy);
        const press = Math.abs(P[2] - A[2] - ((i - a) / (b - a)) * (B[2] - A[2])) * 2;
        if (off + press > worst) { worst = off + press; at = i; }
      }
      if (worst > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }

  // Each point is stored as the small step from the one before: about 3 bytes instead of 50.
  function pack(s) {
    if (s.t === 'txt') return 'T' + JSON.stringify([s.x, s.y, s.s, s.c, s.v]);
    const out = []; let px = 0, py = 0;
    const put = n => { n = n < 0 ? -2 * n - 1 : 2 * n; while (n > 127) { out.push(n & 127 | 128); n = Math.floor(n / 128); } out.push(n); };
    for (const [x, y, p] of s.p) {
      const X = Math.round(x * 10), Y = Math.round(y * 10);
      put(X - px); put(Y - py); px = X; py = Y;
      if (s.t === 'pen') out.push(Math.round(Math.max(0, Math.min(1, p)) * 63));
    }
    let bin = ''; for (const b of out) bin += String.fromCharCode(b);
    return (s.t === 'pen' ? 'P' : 'H') + s.c.slice(1) + Math.round(s.w * 10).toString(36).padStart(2, '0') + btoa(bin);
  }

  function unpack(str) {
    if (str[0] === 'T') { const [x, y, s, c, v] = JSON.parse(str.slice(1)); return { t: 'txt', x, y, s, c, v }; }
    const pen = str[0] === 'P', bin = atob(str.slice(9)), p = []; let i = 0, x = 0, y = 0;
    const get = () => { let n = 0, m = 1, b; do { b = bin.charCodeAt(i++); n += (b & 127) * m; m *= 128; } while (b > 127); return n % 2 ? -(n + 1) / 2 : n / 2; };
    while (i < bin.length) { x += get(); y += get(); p.push([x / 10, y / 10, pen ? bin.charCodeAt(i++) / 63 : .5]); }
    return { t: pen ? 'pen' : 'hl', c: '#' + str.slice(1, 7), w: parseInt(str.slice(7, 9), 36) / 10, p };
  }

  const width = (s, p) => s.w * (.45 + 1.1 * p);

  // One piece of a pen line, used both live and when redrawing.
  function piece(ctx, s, i, k) {
    const a = s.p[i - 2] || s.p[i - 1], b = s.p[i - 1], c = s.p[i];
    ctx.lineWidth = Math.max(.6, (width(s, b[2]) + width(s, c[2])) / 2 * k);
    ctx.beginPath();
    ctx.moveTo((a[0] + b[0]) / 2 * k, (a[1] + b[1]) / 2 * k);
    ctx.quadraticCurveTo(b[0] * k, b[1] * k, (b[0] + c[0]) / 2 * k, (b[1] + c[1]) / 2 * k);
    if (i === s.p.length - 1) ctx.lineTo(c[0] * k, c[1] * k);
    ctx.stroke();
  }

  function draw(ctx, s, k) {
    if (s.t === 'txt' || !s.p.length) return;
    ctx.save(); ctx.strokeStyle = ctx.fillStyle = s.c; ctx.lineJoin = 'round';
    if (s.t === 'hl') {
      ctx.globalAlpha = .4; ctx.lineCap = 'butt'; ctx.lineWidth = s.w * k; ctx.beginPath();
      s.p.forEach((q, i) => i ? ctx.lineTo(q[0] * k, q[1] * k) : ctx.moveTo(q[0] * k, q[1] * k)); ctx.stroke();
    } else {
      ctx.lineCap = 'round';
      if (s.p.length === 1) { const q = s.p[0]; ctx.beginPath(); ctx.arc(q[0] * k, q[1] * k, Math.max(.6, width(s, q[2]) / 2 * k), 0, 7); ctx.fill(); }
      for (let i = 1; i < s.p.length; i++) piece(ctx, s, i, k);
    }
    ctx.restore();
  }

  // Distance from a point to a stroke, for the eraser.
  function near(s, x, y, r) {
    if (s.t === 'txt') return false;
    r += s.w / 2;
    for (let i = 0; i < s.p.length; i++) {
      const a = s.p[Math.max(0, i - 1)], b = s.p[i], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
      const t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
      if (Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) < r) return true;
    }
    return false;
  }

  function inside(poly, x, y) {
    let on = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[i], [bx, by] = poly[j];
      if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) on = !on;
    }
    return on;
  }
  return { simplify, pack, unpack, piece, draw, near, inside };
})();
if (typeof module !== 'undefined') module.exports = Ink;

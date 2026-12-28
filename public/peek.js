// The book on the home page looks at whatever you point to, and blinks now and then.
{
  const eyes = document.getElementById('eyes'), book = document.getElementById('peek'), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let x = 0, y = 0, tx = 0, ty = 0, lid = 1, last = 0, on = 0;
  const draw = () => {
    x += (tx - x) * .16; y += (ty - y) * .16;
    eyes.setAttribute('transform', `translate(${x.toFixed(1)} ${(y + 272 * (1 - lid)).toFixed(1)}) scale(1 ${lid})`);
    on = Math.abs(tx - x) + Math.abs(ty - y) > .3 ? requestAnimationFrame(draw) : 0;
  };
  const look = (px, py) => { const b = book.getBoundingClientRect(), dx = px - b.left - b.width / 2, dy = py - b.top - b.height * .44, d = Math.hypot(dx, dy) || 1, r = Math.min(1, d / 260); tx = dx / d * 24 * r; ty = dy / d * 22 * r; on ||= requestAnimationFrame(draw); };
  if (!still) {
    const see = e => { last = Date.now(); look(e.clientX, e.clientY); };
    addEventListener('pointermove', see); addEventListener('pointerdown', see);
    setInterval(() => {
      if (!document.getElementById('home').offsetParent && getComputedStyle(document.getElementById('home')).display === 'none' || document.hidden) return;
      lid = .08; draw(); setTimeout(() => { lid = 1; draw(); }, 130);
      if (Date.now() - last > 4000) { const a = Math.random() * 6.3; tx = Math.cos(a) * 18; ty = Math.sin(a) * 14; on ||= requestAnimationFrame(draw); }
    }, 3600);
  }
}

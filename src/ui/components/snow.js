// Снег для новогоднего ивента. Отключается при prefers-reduced-motion.

export function startSnow() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const cv = document.createElement('canvas');
  cv.className = 'snow';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');
  let w, h, raf;
  const flakes = [];
  const resize = () => {
    w = cv.width = innerWidth;
    h = cv.height = innerHeight;
  };
  resize();
  addEventListener('resize', resize);
  const N = Math.min(90, Math.round(innerWidth / 16));
  for (let i = 0; i < N; i++) {
    flakes.push({ x: Math.random() * w, y: Math.random() * h, r: 0.8 + Math.random() * 2.2, v: 0.3 + Math.random() * 0.9, d: Math.random() * 6 });
  }
  const loop = (t) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.75)';
    for (const f of flakes) {
      f.y += f.v;
      f.x += Math.sin(t / 1400 + f.d) * 0.35;
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      g.beginPath();
      g.arc(f.x, f.y, f.r, 0, 6.283);
      g.fill();
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); cv.remove(); removeEventListener('resize', resize); };
}

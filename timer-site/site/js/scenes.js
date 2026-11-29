/*
 * Builds the decorative SVG scenery (stars, misty ridges, pine treeline,
 * leaves). Purely visual; uses a seeded random generator so the scene looks
 * the same on every visit.
 */
(function () {
  let seed = 7;
  function rnd() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (id) => document.getElementById(id);

  // Smooth ridge across a 1000-wide viewBox. Returns path closed to bottom.
  function ridge(baseY, amp, step, h) {
    let d = 'M0 ' + h + ' L0 ' + baseY.toFixed(1);
    let prevX = 0;
    let prevY = baseY;
    for (let x = step; x <= 1000 + step; x += step) {
      const y = baseY - amp * (0.35 + 0.65 * rnd()) + amp * 0.5;
      const cx = (prevX + x) / 2;
      d += ' Q' + prevX.toFixed(0) + ' ' + prevY.toFixed(1) + ' ' + cx.toFixed(0) + ' ' + ((prevY + y) / 2).toFixed(1);
      prevX = x;
      prevY = y;
    }
    d += ' L1000 ' + h + ' Z';
    return d;
  }

  // Jagged pine treeline.
  function pines(baseY, minH, maxH, h) {
    let d = 'M0 ' + h + ' L0 ' + baseY;
    let x = 0;
    while (x < 1000) {
      const w = 10 + rnd() * 16;
      const th = minH + rnd() * (maxH - minH);
      const tip = baseY - th;
      // Two-tier tree shape.
      d += ' L' + (x + w * 0.1).toFixed(1) + ' ' + (baseY - th * 0.15).toFixed(1);
      d += ' L' + (x + w * 0.35).toFixed(1) + ' ' + (baseY - th * 0.55).toFixed(1);
      d += ' L' + (x + w * 0.28).toFixed(1) + ' ' + (baseY - th * 0.55).toFixed(1);
      d += ' L' + (x + w * 0.5).toFixed(1) + ' ' + tip.toFixed(1);
      d += ' L' + (x + w * 0.72).toFixed(1) + ' ' + (baseY - th * 0.55).toFixed(1);
      d += ' L' + (x + w * 0.65).toFixed(1) + ' ' + (baseY - th * 0.55).toFixed(1);
      d += ' L' + (x + w * 0.9).toFixed(1) + ' ' + (baseY - th * 0.15).toFixed(1);
      x += w * (0.7 + rnd() * 0.5);
      d += ' L' + x.toFixed(1) + ' ' + (baseY - rnd() * 6).toFixed(1);
    }
    d += ' L1000 ' + h + ' Z';
    return d;
  }

  function leafBranch(svg, x0, y0, x1, y1, count, size, rot) {
    const g = document.createElementNS(NS, 'g');
    const stem = document.createElementNS(NS, 'path');
    const mx = (x0 + x1) / 2 + 30;
    const my = (y0 + y1) / 2 - 20;
    stem.setAttribute('d', 'M' + x0 + ' ' + y0 + ' Q' + mx + ' ' + my + ' ' + x1 + ' ' + y1);
    stem.setAttribute('class', 'stem');
    g.appendChild(stem);
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      const px = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1;
      const py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1;
      [-1, 1].forEach((side) => {
        if (rnd() < 0.15) return; // a few gaps look more natural
        const leaf = document.createElementNS(NS, 'path');
        const s = size * (0.75 + rnd() * 0.6);
        // Pointed leaf: base at 0,0, tip at 0,-2s
        leaf.setAttribute('d', 'M0 0 C ' + (s * 0.75).toFixed(1) + ' ' + (-s * 0.5).toFixed(1) + ' ' + (s * 0.55).toFixed(1) + ' ' + (-s * 1.5).toFixed(1) + ' 0 ' + (-s * 2.1).toFixed(1) +
          ' C ' + (-s * 0.55).toFixed(1) + ' ' + (-s * 1.5).toFixed(1) + ' ' + (-s * 0.75).toFixed(1) + ' ' + (-s * 0.5).toFixed(1) + ' 0 0 Z');
        const angle = rot + 90 + side * (50 + rnd() * 35);
        leaf.setAttribute('transform', 'translate(' + px.toFixed(1) + ' ' + py.toFixed(1) + ') rotate(' + angle.toFixed(0) + ')');
        leaf.setAttribute('class', 'leaf l' + (1 + Math.floor(rnd() * 3)));
        g.appendChild(leaf);
      });
    }
    svg.appendChild(g);
  }

  function build() {
    // Stars (Focus)
    const stars = $('stars');
    if (stars) {
      for (let i = 0; i < 70; i++) {
        const c = document.createElementNS(NS, 'circle');
        c.setAttribute('cx', (rnd() * 1000).toFixed(0));
        c.setAttribute('cy', (rnd() * 1000).toFixed(0));
        c.setAttribute('r', (0.6 + rnd() * 1.3).toFixed(1));
        c.setAttribute('opacity', (0.15 + rnd() * 0.4).toFixed(2));
        stars.appendChild(c);
      }
    }
    // Misty ridges (Meditation)
    seed = 11;
    const r = [[150, 70, 140], [200, 60, 110], [250, 50, 90], [300, 40, 70]];
    r.forEach((p, i) => { const el = $('ridge' + (i + 1)); if (el) el.setAttribute('d', ridge(p[0], p[1], p[2], 400)); });
    // Lake hills & pines (Wind Down)
    seed = 23;
    const hill = $('hill1');
    if (hill) hill.setAttribute('d', ridge(170, 110, 160, 300));
    const pf = $('pinesFar');
    if (pf) pf.setAttribute('d', pines(250, 25, 60, 300));
    const pn = $('pinesNear');
    if (pn) pn.setAttribute('d', pines(300, 30, 120, 300));
    // Leaves
    seed = 41;
    const tl = $('leavesTL');
    if (tl) {
      leafBranch(tl, -10, 30, 230, 120, 7, 16, 20);
      leafBranch(tl, -10, 150, 170, 300, 6, 15, 40);
      leafBranch(tl, 0, 260, 120, 400, 5, 14, 60);
    }
    const bl = $('leavesBL');
    if (bl) {
      leafBranch(bl, -10, 300, 160, 140, 7, 13, -30);
      leafBranch(bl, 40, 310, 240, 210, 6, 12, -50);
    }
  }

  TimerApp.scenes = { build };
})();

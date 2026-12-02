(() => {
  'use strict';

  const RAMP = ' .,:-=+*cxoaX#%&@';
  const WORLD_W = 1000;
  const WORLD_H = 1100;
  const FPS = 30;
  const PALETTES = [
    { petals: ['#9f1834', '#d43e51', '#e96870', '#f0a0a1', '#bd4158', '#7d1836', '#e98576'], edge: '#ffd1bd' },
    { petals: ['#e45738', '#f18b46', '#edbd62', '#c94048', '#f3d09b', '#a42d44', '#e87862'], edge: '#ffe2b5' },
    { petals: ['#f3eee6', '#ead6cd', '#dbaeb0', '#faf3e9', '#c88c98', '#f6c6bd', '#e6ded1'], edge: '#ffffff' },
  ];

  const screen = document.getElementById('screen');
  const screenCtx = screen.getContext('2d');
  const buffer = document.createElement('canvas');
  const bufferCtx = buffer.getContext('2d', { willReadFrequently: true });

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const radians = (degrees) => degrees * Math.PI / 180;
  const progress = (time, start, duration) => clamp((time - start) / duration, 0, 1);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const smooth = (a, b, t) => {
    const x = clamp((t - a) / (b - a), 0, 1);
    return x * x * (3 - 2 * x);
  };

  function random(seed) {
    return () => {
      seed |= 0;
      seed = seed + 0x6D2B79F5 | 0;
      let n = Math.imul(seed ^ seed >>> 15, 1 | seed);
      n = n + Math.imul(n ^ n >>> 7, 61 | n) ^ n;
      return ((n ^ n >>> 14) >>> 0) / 4294967296;
    };
  }

  function colorRgb(color) {
    if (color.startsWith('rgb')) return color.match(/\d+/g).slice(0, 3).map(Number);
    const value = Number.parseInt(color.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  }

  function mixColor(a, b, amount) {
    const A = colorRgb(a), B = colorRgb(b);
    return `rgb(${Math.round(lerp(A[0], B[0], amount))},${Math.round(lerp(A[1], B[1], amount))},${Math.round(lerp(A[2], B[2], amount))})`;
  }

  function pointOnCurve(points, t) {
    const u = 1 - t;
    return [
      u * u * u * points[0][0] + 3 * u * u * t * points[1][0] + 3 * u * t * t * points[2][0] + t * t * t * points[3][0],
      u * u * u * points[0][1] + 3 * u * u * t * points[1][1] + 3 * u * t * t * points[2][1] + t * t * t * points[3][1],
    ];
  }

  function angleOnCurve(points, t) {
    const before = pointOnCurve(points, Math.max(0, t - 0.01));
    const after = pointOnCurve(points, Math.min(1, t + 0.01));
    return Math.atan2(after[1] - before[1], after[0] - before[0]);
  }

  let time = 0;
  function sway(x, y) {
    const lift = clamp((1080 - y) / 780, 0, 1);
    return [x + Math.sin(time * 0.72 + y * 0.005) * 15 * lift + Math.sin(time * 0.38 + x * 0.004) * 6 * lift, y];
  }

  function buildBouquet() {
    const rng = random(418);
    const bouquet = { stems: [], leaves: [], roses: [], filler: [] };
    const tops = [
      [270, 410], [385, 285], [525, 420], [665, 270],
      [755, 435], [405, 535], [620, 510],
    ];
    const openingOrder = tops.map((_, i) => i).sort(() => rng() - 0.5);

    tops.forEach(([x, y], i) => {
      const baseX = 420 + rng() * 160;
      const curve = [
        [baseX, 1070],
        [baseX + (x - baseX) * 0.12 + (rng() - 0.5) * 60, 850 + (rng() - 0.5) * 50],
        [lerp(baseX, x, 0.72) + (rng() - 0.5) * 75, y + 225 + (rng() - 0.5) * 65],
        [x, y],
      ];
      const stem = { curve, start: rng() * 0.45 };
      bouquet.stems.push(stem);

      for (let j = 0; j < 4; j++) {
        const at = 0.28 + j * 0.14 + rng() * 0.04;
        bouquet.leaves.push({
          curve, at, side: j % 2 ? 1 : -1, phase: rng() * Math.PI * 2,
          length: 90 + rng() * 65, width: 27 + rng() * 15,
          spread: radians(42 + rng() * 24),
          start: 0.85 + at * 1.15 + rng() * 0.3,
          tint: rng(),
        });
      }

      const petalRings = [
        { count: 8, petals: [] },
        { count: 7, petals: [] },
        { count: 6, petals: [] },
        { count: 5, petals: [] },
      ];
      for (const ring of petalRings) {
        for (let j = 0; j < ring.count; j++) {
          ring.petals.push({
            width: 0.72 + rng() * 0.58,
            height: 0.74 + rng() * 0.55,
            twist: (rng() - 0.5) * 0.58,
            curl: (rng() - 0.5) * 1.25,
            phase: rng() * Math.PI * 2,
            delay: j / ring.count * 0.16 + rng() * 0.05,
            tint: (rng() - 0.5) * 0.55,
          });
        }
      }

      const rank = openingOrder.indexOf(i);
      bouquet.roses.push({
        stem,
        radius: 70 + rng() * 30,
        tilt: (rng() - 0.5) * 0.72,
        squash: 0.65 + rng() * 0.35,
        maxOpen: rank > 5 ? 0.38 + rng() * 0.1 : rank > 3 ? 0.64 + rng() * 0.14 : 1,
        shade: rank % PALETTES[0].petals.length,
        start: 3.1 + rank * 0.16,
        openAt: 5.2 + rank * 0.58,
        seed: rng(),
        petalRings,
      });
    });

    const clusters = [
      [245, 505], [765, 510], [335, 330], [690, 325], [500, 610],
    ];
    clusters.forEach(([cx, cy], clusterIndex) => {
      const base = [lerp(500, cx, 0.5), cy + 170];
      const blossoms = [];
      for (let i = 0; i < 6; i++) {
        blossoms.push({
          x: cx + (rng() - 0.5) * 115,
          y: cy + (rng() - 0.5) * 95,
          size: 3 + rng() * 3,
          phase: rng() * Math.PI * 2,
        });
      }
      bouquet.filler.push({ base, blossoms, start: 2.6 + clusterIndex * 0.18, front: clusterIndex % 2 === 1 });
    });
    return bouquet;
  }

  const bouquet = buildBouquet();
  let columns = 0, rows = 0, cellWidth = 0, cellHeight = 0, fontSize = 0, dpr = 1;
  let paletteIndex = 0;
  let startTime = performance.now();
  let lastFrame = 0;
  const styleCache = new Map();

  function cachedStyle(r, g, b) {
    const qr = r & 0xf8, qg = g & 0xf8, qb = b & 0xf8;
    const key = (qr << 16) | (qg << 8) | qb;
    let value = styleCache.get(key);
    if (!value) {
      value = `rgb(${qr},${qg},${qb})`;
      styleCache.set(key, value);
    }
    return value;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth, height = window.innerHeight;
    fontSize = clamp(Math.floor(Math.min(width / 100, height / 86)), 5, 11);
    screenCtx.font = `bold ${fontSize}px Menlo, Consolas, "DejaVu Sans Mono", monospace`;
    cellWidth = screenCtx.measureText('M').width || fontSize * 0.6;
    cellHeight = fontSize;
    screen.width = Math.floor(width * dpr);
    screen.height = Math.floor(height * dpr);
    columns = Math.ceil(width / cellWidth);
    rows = Math.ceil(height / cellHeight);
    buffer.width = columns;
    buffer.height = rows;
  }

  function drawCurve(ctx, points, amount, width, color) {
    if (amount <= 0) return;
    ctx.beginPath();
    const steps = 30;
    for (let i = 0; i <= steps; i++) {
      const p = sway(...pointOnCurve(points, amount * i / steps));
      if (i === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  function drawLeaf(ctx, leaf) {
    const unfurl = easeOut(progress(time, leaf.start, 1.25));
    if (!unfurl) return;
    const [x0, y0] = pointOnCurve(leaf.curve, leaf.at);
    const [x, y] = sway(x0, y0);
    const breeze = Math.sin(time * 0.9 + leaf.phase) * 0.045;
    const angle = angleOnCurve(leaf.curve, leaf.at) + leaf.side * leaf.spread + breeze;
    const length = leaf.length * unfurl * (0.96 + 0.04 * Math.sin(time + leaf.phase));
    const width = leaf.width * (0.35 + unfurl * 0.65);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(length * 0.15, -width * 0.72, length * 0.38, -width * 0.78);
    for (let tooth = 0; tooth < 4; tooth++) {
      const t = 0.4 + tooth * 0.12;
      ctx.lineTo(length * (t + 0.035), -width * (0.58 - tooth * 0.08));
      ctx.lineTo(length * (t + 0.075), -width * (0.78 - tooth * 0.09));
    }
    ctx.quadraticCurveTo(length * 0.88, -width * 0.34, length * 0.82, width * 0.4);
    for (let tooth = 3; tooth >= 0; tooth--) {
      const t = 0.4 + tooth * 0.12;
      ctx.lineTo(length * t, width * (0.78 - tooth * 0.09));
      ctx.lineTo(length * (t - 0.04), width * (0.58 - tooth * 0.08));
    }
    ctx.quadraticCurveTo(length * 0.15, width * 0.56, 0, 0);
    const gradient = ctx.createLinearGradient(0, 0, length, 0);
    gradient.addColorStop(0, '#24472a');
    gradient.addColorStop(0.52, leaf.tint > 0.5 ? '#477744' : '#396b3b');
    gradient.addColorStop(1, '#86a65c');
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.58)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(193,205,137,0.58)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(length * 0.5, -leaf.side * width * 0.04, length * 0.95, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(176,197,126,0.34)';
    ctx.lineWidth = 1.5;
    for (let vein = 1; vein <= 4; vein++) {
      const t = vein * 0.16;
      ctx.beginPath();
      ctx.moveTo(length * t, 0);
      ctx.lineTo(length * (t + 0.1), -width * 0.48 * (1 - t));
      ctx.moveTo(length * t, 0);
      ctx.lineTo(length * (t + 0.1), width * 0.48 * (1 - t));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFiller(ctx, cluster, front) {
    if (cluster.front !== front) return;
    const appear = easeOut(progress(time, cluster.start, 2.1));
    if (!appear) return;
    const [bx, by] = sway(...cluster.base);
    for (const flower of cluster.blossoms) {
      const reveal = easeOut(progress(time, cluster.start + 0.35, 1.8));
      if (!reveal) continue;
      const [x, y] = sway(flower.x, flower.y);
      ctx.strokeStyle = '#6f8c50';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(lerp(bx, x, 0.55), lerp(by, y, 0.45), lerp(bx, x, reveal), lerp(by, y, reveal));
      ctx.stroke();
      const twinkle = 0.85 + 0.15 * Math.sin(time * 2.2 + flower.phase);
      ctx.fillStyle = `rgba(255,244,230,${twinkle})`;
      for (let petal = 0; petal < 5; petal++) {
        const angle = petal * Math.PI * 2 / 5 + flower.phase;
        ctx.beginPath();
        ctx.arc(x + Math.cos(angle) * flower.size * 0.65, y + Math.sin(angle) * flower.size * 0.65,
          flower.size * 0.48 * reveal, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#e6c576';
      ctx.beginPath();
      ctx.arc(x, y, flower.size * 0.26 * reveal, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPetal(ctx, width, height, color, edge, rotation, offset, highlight, curl, flutter) {
    ctx.save();
    ctx.rotate(rotation + flutter);
    ctx.translate(curl * width * 0.12, -offset);
    const tip = curl * width * 0.28;
    ctx.beginPath();
    ctx.moveTo(-width * 0.38, 0);
    ctx.bezierCurveTo(-width * 0.98, -height * 0.1, -width * 0.82 + tip * 0.2, -height * 0.7, tip, -height);
    ctx.bezierCurveTo(width * 0.76 + tip, -height * 0.7, width * 0.95, -height * 0.12, width * 0.38, 0);
    ctx.closePath();
    const gradient = ctx.createLinearGradient(-width * 0.5, 0, width * 0.5, -height);
    gradient.addColorStop(0, mixColor(color, '#35121b', 0.28));
    gradient.addColorStop(0.52, color);
    gradient.addColorStop(0.88, mixColor(color, edge, 0.54));
    gradient.addColorStop(1, edge);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(31,8,17,0.82)';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,224,205,${highlight})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-width * 0.04, -height * 0.12);
    ctx.bezierCurveTo(-width * 0.17, -height * 0.4, width * 0.16, -height * 0.62, tip * 0.65, -height * 0.91);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(82,20,37,0.56)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-width * 0.17, -height * 0.15);
    ctx.quadraticCurveTo(-width * 0.28, -height * 0.43, -width * 0.05, -height * 0.68);
    ctx.stroke();
    ctx.restore();
  }

  function drawRose(ctx, rose, palette) {
    const stemProgress = easeInOut(progress(time, rose.stem.start, 2.7));
    if (stemProgress < 0.98) return;
    const growth = easeOut(progress(time, rose.start, 2.25));
    if (!growth) return;
    const open = easeInOut(progress(time, rose.openAt, 3.4)) * rose.maxOpen;
    const [x, y] = sway(...pointOnCurve(rose.stem.curve, 1));
    const radius = rose.radius * growth;
    const roseColor = palette.petals[rose.shade];
    const blush = smooth(0.1, 0.85, open);
    const petalColor = mixColor('#6f8d4b', roseColor, blush);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rose.tilt + Math.sin(time * 0.72 + rose.seed * 8) * 0.045);
    ctx.scale(1, rose.squash);

    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate(i * Math.PI * 2 / 5 + rose.seed);
      ctx.fillStyle = mixColor('#365e36', '#78964b', open * 0.24);
      ctx.beginPath();
      ctx.moveTo(-radius * 0.14, radius * 0.12);
      ctx.quadraticCurveTo(-radius * 0.3, radius * 0.03, -radius * (0.18 + open * 0.06), -radius * (0.3 + open * 0.28));
      ctx.quadraticCurveTo(-radius * 0.02, -radius * (0.21 + open * 0.12), radius * 0.14, radius * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,57,32,0.72)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    const rings = [
      { h: 0.88, w: 0.87, radius: 0.24, phase: 0.1 },
      { h: 0.72, w: 0.78, radius: 0.13, phase: 0.4 },
      { h: 0.6, w: 0.72, radius: 0.05, phase: 0.16 },
      { h: 0.48, w: 0.68, radius: 0.01, phase: 0.5 },
    ];
    rings.forEach((ring, ringIndex) => {
      const data = rose.petalRings[ringIndex];
      data.petals.forEach((petal, i) => {
        const unfurl = smooth(petal.delay + ringIndex * 0.018, 0.78 + petal.delay, open);
        const size = growth * (0.2 + unfurl * 0.8);
        const angle = i * Math.PI * 2 / data.count + ring.phase + petal.twist * (0.25 + 0.75 * unfurl);
        const layerTone = ringIndex === 0
          ? mixColor(roseColor, '#4f1022', 0.18)
          : ringIndex === 3 ? mixColor(roseColor, '#ffd2bd', 0.12) : roseColor;
        const target = petal.tint > 0
          ? mixColor(layerTone, '#ffe2cf', petal.tint)
          : mixColor(layerTone, '#571326', -petal.tint);
        const color = mixColor('#668347', target, smooth(0.03, 0.66, unfurl));
        const edge = mixColor('#9aab63', palette.edge, unfurl);
        const flutter = Math.sin(time * 1.25 + petal.phase) * 0.075 * open;
        const height = radius * ring.h * size * petal.height;
        const width = radius * ring.w * size * petal.width;
        const offset = radius * ring.radius * size;
        drawPetal(ctx, width, height, color, edge,
          angle + Math.PI / 2, offset, 0.12 + unfurl * 0.46,
          petal.curl * unfurl, flutter);
      });
    });

    const heartRadius = radius * (0.13 + open * 0.11);
    const heart = ctx.createRadialGradient(-heartRadius * 0.3, -heartRadius * 0.35, 1, 0, 0, heartRadius * 1.5);
    heart.addColorStop(0, mixColor(petalColor, '#ffe29b', 0.38));
    heart.addColorStop(0.48, mixColor(petalColor, '#a02b43', 0.48));
    heart.addColorStop(1, mixColor(petalColor, '#30101b', 0.52));
    ctx.fillStyle = heart;
    ctx.beginPath();
    ctx.ellipse(0, -radius * 0.015, heartRadius * 1.08, heartRadius * 0.82, -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(255,225,172,${open * 0.82})`;
    ctx.lineWidth = Math.max(3, radius * 0.055);
    ctx.beginPath();
    for (let i = 0; i <= 56; i++) {
      const angle = i * 0.16 + rose.seed;
      const r = heartRadius * (0.05 + i / 56 * 0.96);
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r * 0.82;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawVase(ctx) {
    const appear = easeOut(progress(time, 2.2, 1.8));
    if (!appear) return;
    ctx.save();
    ctx.globalAlpha = appear;

    const glass = ctx.createLinearGradient(330, 0, 670, 0);
    glass.addColorStop(0, 'rgba(75,139,155,0.78)');
    glass.addColorStop(0.12, 'rgba(183,225,214,0.43)');
    glass.addColorStop(0.34, 'rgba(44,95,119,0.54)');
    glass.addColorStop(0.66, 'rgba(68,125,143,0.42)');
    glass.addColorStop(0.88, 'rgba(196,226,210,0.48)');
    glass.addColorStop(1, 'rgba(48,91,112,0.78)');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(425, 748);
    ctx.bezierCurveTo(424, 782, 438, 807, 459, 818);
    ctx.bezierCurveTo(497, 838, 649, 824, 658, 908);
    ctx.bezierCurveTo(668, 994, 607, 1045, 574, 1060);
    ctx.quadraticCurveTo(500, 1081, 426, 1060);
    ctx.bezierCurveTo(393, 1045, 332, 994, 342, 908);
    ctx.bezierCurveTo(351, 824, 503, 838, 541, 818);
    ctx.bezierCurveTo(562, 807, 576, 782, 575, 748);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,230,219,0.88)';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(219,245,226,0.72)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(437, 787);
    ctx.bezierCurveTo(446, 834, 382, 866, 371, 920);
    ctx.bezierCurveTo(360, 976, 402, 1024, 432, 1043);
    ctx.moveTo(558, 787);
    ctx.bezierCurveTo(549, 834, 618, 866, 629, 920);
    ctx.bezierCurveTo(640, 976, 598, 1024, 568, 1043);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(158,211,211,0.68)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(383, 935);
    ctx.quadraticCurveTo(500, 952, 617, 935);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(500, 1058, 77, 13, 0, 0, Math.PI);
    ctx.stroke();

    ctx.fillStyle = 'rgba(8,20,31,0.88)';
    ctx.beginPath();
    ctx.ellipse(500, 750, 79, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(224,247,224,0.96)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(500, 748, 91, 18, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(132,190,195,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(500, 753, 75, 12, 0, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();
    ctx.restore();
  }

  function drawScene(ctx, palette) {
    const halo = ctx.createRadialGradient(500, 475, 30, 500, 475, 510);
    halo.addColorStop(0, 'rgba(79,20,37,0.23)');
    halo.addColorStop(1, 'rgba(5,3,5,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    for (const cluster of bouquet.filler) drawFiller(ctx, cluster, false);
    for (const stem of bouquet.stems) {
      const amount = easeInOut(progress(time, stem.start, 2.7));
      drawCurve(ctx, stem.curve, amount, 8, '#527d43');
    }
    for (const leaf of bouquet.leaves) drawLeaf(ctx, leaf);
    drawVase(ctx);
    const roses = bouquet.roses.slice().sort((a, b) =>
      pointOnCurve(a.stem.curve, 1)[1] - pointOnCurve(b.stem.curve, 1)[1]);
    for (const rose of roses) drawRose(ctx, rose, palette);
    for (const cluster of bouquet.filler) drawFiller(ctx, cluster, true);
  }

  function render(palette) {
    const aspect = cellHeight / cellWidth;
    const scale = Math.min(columns / WORLD_W, rows * aspect / WORLD_H) * 0.96;
    bufferCtx.setTransform(1, 0, 0, 1, 0, 0);
    bufferCtx.fillStyle = '#050305';
    bufferCtx.fillRect(0, 0, columns, rows);
    bufferCtx.setTransform(scale, 0, 0, scale / aspect,
      (columns - WORLD_W * scale) / 2,
      (rows - WORLD_H * scale / aspect) / 2);
    drawScene(bufferCtx, palette);

    const pixels = bufferCtx.getImageData(0, 0, columns, rows).data;
    screenCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    screenCtx.fillStyle = '#050305';
    screenCtx.fillRect(0, 0, screen.width, screen.height);
    screenCtx.save();
    screenCtx.globalAlpha = 0.3;
    screenCtx.filter = `blur(${Math.round(cellHeight * 0.28)}px)`;
    screenCtx.drawImage(buffer, 0, 0, columns * cellWidth, rows * cellHeight);
    screenCtx.restore();
    screenCtx.textBaseline = 'top';

    const rampMax = RAMP.length - 1;
    const shimmer = Math.floor(time * 8);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const i = (y * columns + x) * 4;
        const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
        const brightest = Math.max(r, g, b);
        if (brightest < 13) continue;
        const value = brightest / 255;
        const hash = ((x * 73856093) ^ (y * 19349663) ^ (shimmer * 83492791)) >>> 0;
        const jitter = hash % 9 === 0 ? (hash & 8 ? 1 : -1) : 0;
        const glyph = clamp(Math.round(Math.pow(value, 0.72) * rampMax) + jitter, 1, rampMax);
        const gain = Math.min(1.28, (38 + 217 * value) / brightest);
        screenCtx.fillStyle = cachedStyle(
          Math.min(255, r * gain | 0),
          Math.min(255, g * gain | 0),
          Math.min(255, b * gain | 0),
        );
        screenCtx.fillText(RAMP[glyph], x * cellWidth, y * cellHeight);
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (now - lastFrame < 1000 / FPS) return;
    lastFrame = now;
    time = (now - startTime) / 1000;
    render(PALETTES[paletteIndex]);
  }

  function replay() {
    startTime = performance.now();
  }

  window.addEventListener('resize', resize);
  screen.addEventListener('click', replay);
  window.addEventListener('keydown', (event) => {
    if (event.key === ' ' || event.key.toLowerCase() === 'r') replay();
    if (event.key.toLowerCase() === 'p' || event.key.toLowerCase() === 'c') {
      paletteIndex = (paletteIndex + 1) % PALETTES.length;
      replay();
    }
  });

  const query = new URLSearchParams(location.search);
  if (query.has('p')) paletteIndex = clamp(Number(query.get('p')) | 0, 0, PALETTES.length - 1);
  if (query.has('t')) startTime = performance.now() - Number(query.get('t')) * 1000;
  resize();
  requestAnimationFrame(frame);
})();

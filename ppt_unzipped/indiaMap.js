/**
 * THE LIVING PLANET — indiaMap.js
 * Clean, accurate 2D map of India rendered as an inline SVG overlay.
 * (Not 3D — per spec.)
 *
 * Highlights 7 regions:
 *   Ladakh, Meghalaya, Chhattisgarh, Odisha,
 *   Kerala / Keralam, Andaman & Nicobar (inset), Lakshadweep (inset)
 *
 * Returns: { element, show, hide, dispose }
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

// ── India outline (approximate but recognisable) ────────────
const INDIA_PATH = `M 400 60
L 430 85, 470 120, 510 145, 555 165
L 575 195, 600 195, 640 190, 680 195, 710 210
L 730 245, 740 285, 745 320
L 735 355, 720 375
L 700 370, 695 350, 700 320
L 715 290, 720 265, 715 245
L 700 240, 685 245, 665 250
L 640 275, 625 305
L 610 350, 605 400, 600 440
L 595 480, 580 520
L 555 580, 530 640
L 500 700, 470 750
L 440 795, 420 830
L 405 825, 395 800
L 385 760, 375 720
L 360 680, 350 640
L 340 595, 330 550
L 320 510, 310 475
L 295 440, 280 405
L 260 380, 240 370
L 220 365, 205 355
L 190 335, 180 315
L 165 300, 155 285
L 165 260, 185 240
L 205 215, 230 190
L 250 165, 275 140
L 305 115, 340 95
L 370 78, 400 60 Z`;

// ── Highlighted state regions (approximate polygons) ───────
const REGION_POLYGONS = {
  Ladakh:       `M 400 60 L 440 75 L 465 105 L 460 140 L 435 155 L 405 130 L 395 100 Z`,
  Meghalaya:    `M 665 258 L 705 252 L 715 265 L 715 285 L 700 295 L 675 290 L 660 275 Z`,
  Chhattisgarh: `M 480 390 L 520 380 L 550 415 L 550 470 L 525 510 L 495 505 L 475 470 L 470 425 Z`,
  Odisha:       `M 555 400 L 600 380 L 615 420 L 615 470 L 590 510 L 555 510 L 540 470 L 545 435 Z`,
  Keralam:      `M 355 640 L 385 635 L 395 700 L 390 770 L 365 800 L 345 780 L 345 700 L 350 660 Z`,
};

// ── Label positions + pointer endpoints ─────────────────────
const LABELS = [
  { name: 'LADAKH',        lx: 100, ly: 100,  px: 420, py: 115, align: 'start' },
  { name: 'MEGHALAYA',     lx: 750, ly: 100,  px: 690, py: 275, align: 'end'   },
  { name: 'CHHATTISGARH',  lx: 740, ly: 400,  px: 520, py: 450, align: 'end'   },
  { name: 'ODISHA',        lx: 740, ly: 520,  px: 585, py: 470, align: 'end'   },
  { name: 'KERALAM',       lx: 100, ly: 740,  px: 375, py: 720, align: 'start' },
  { name: 'ANDAMAN & NICOBAR', lx: 700, ly: 780, px: 720, py: 780, align: 'end', inset: 'andaman' },
  { name: 'LAKSHADWEEP',   lx: 100, ly: 520,  px: 120, py: 520, align: 'start', inset: 'lakshadweep' },
];

function el(tag, attrs = {}, text = null) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== null) e.textContent = text;
  return e;
}

export function createIndiaMap(container) {
  const svg = el('svg', {
    viewBox: '0 0 800 900',
    preserveAspectRatio: 'xMidYMid meet',
    style: `
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      z-index: 55;
      opacity: 0;
      pointer-events: none;
    `,
  });

  // ── Main India outline ────────────────────────────────
  svg.appendChild(el('path', {
    d: INDIA_PATH,
    fill: '#e8e2d4',
    stroke: '#7a6a4a',
    'stroke-width': 1.5,
    'stroke-linejoin': 'round',
  }));

  // ── Highlighted regions ───────────────────────────────
  for (const [name, path] of Object.entries(REGION_POLYGONS)) {
    svg.appendChild(el('path', {
      d: path,
      fill: '#b8c68a',
      stroke: '#7a6a4a',
      'stroke-width': 1,
      opacity: 0.75,
      'stroke-linejoin': 'round',
    }));
  }

  // ── Subtle internal "state" lines ─────────────────────
  const stateLines = [
    'M 300 260 Q 380 300 420 280',          // NW/Central divider
    'M 460 300 L 480 390',                  // into Chhattisgarh
    'M 555 165 Q 580 240 660 250',          // NE corridor
    'M 330 550 Q 360 600 350 640',          // into Kerala
  ];
  for (const d of stateLines) {
    svg.appendChild(el('path', {
      d,
      fill: 'none',
      stroke: '#c0b090',
      'stroke-width': 0.7,
      'stroke-dasharray': '3 2',
    }));
  }

  // ── Inset boxes for island groups ─────────────────────
  // Andaman & Nicobar — Bay of Bengal, inset on the right
  const andaman = el('g', {
    transform: 'translate(680 700)',
  });
  andaman.appendChild(el('rect', {
    x: 0, y: 0, width: 90, height: 130,
    fill: '#f4efe2', stroke: '#7a6a4a', 'stroke-width': 1,
    rx: 6,
  }));
  // Small island shapes
  const andamanIslands = [
    { x: 30, y: 20, r: 3 },
    { x: 35, y: 45, r: 4 },
    { x: 40, y: 70, r: 3.5 },
    { x: 45, y: 95, r: 3 },
    { x: 50, y: 115, r: 2 },
  ];
  for (const isl of andamanIslands) {
    andaman.appendChild(el('circle', {
      cx: isl.x, cy: isl.y, r: isl.r,
      fill: '#b8c68a', stroke: '#7a6a4a', 'stroke-width': 0.5,
    }));
  }
  andaman.appendChild(el('text', {
    x: 45, y: -6,
    'text-anchor': 'middle',
    'font-size': 10,
    'font-weight': 600,
    fill: '#4a4030',
    'letter-spacing': 0.5,
  }, 'ANDAMAN & NICOBAR'));
  svg.appendChild(andaman);

  // Pointer from Andaman inset to Bay of Bengal
  svg.appendChild(el('line', {
    x1: 680, y1: 760,
    x2: 620, y2: 560,
    stroke: '#7a6a4a',
    'stroke-width': 1,
    'stroke-dasharray': '3 3',
  }));

  // Lakshadweep — Arabian Sea, inset on the left
  const lakshadweep = el('g', {
    transform: 'translate(60 420)',
  });
  lakshadweep.appendChild(el('rect', {
    x: 0, y: 0, width: 90, height: 100,
    fill: '#f4efe2', stroke: '#7a6a4a', 'stroke-width': 1,
    rx: 6,
  }));
  const lakIslands = [
    { x: 25, y: 25, r: 2.5 },
    { x: 40, y: 45, r: 2 },
    { x: 55, y: 60, r: 2.5 },
    { x: 30, y: 75, r: 2 },
  ];
  for (const isl of lakIslands) {
    lakshadweep.appendChild(el('circle', {
      cx: isl.x, cy: isl.y, r: isl.r,
      fill: '#b8c68a', stroke: '#7a6a4a', 'stroke-width': 0.5,
    }));
  }
  lakshadweep.appendChild(el('text', {
    x: 45, y: -6,
    'text-anchor': 'middle',
    'font-size': 10,
    'font-weight': 600,
    fill: '#4a4030',
    'letter-spacing': 0.5,
  }, 'LAKSHADWEEP'));
  svg.appendChild(lakshadweep);

  // Pointer from Lakshadweep inset to Arabian Sea
  svg.appendChild(el('line', {
    x1: 150, y1: 470,
    x2: 330, y2: 560,
    stroke: '#7a6a4a',
    'stroke-width': 1,
    'stroke-dasharray': '3 3',
  }));

  // ── Main region labels + pointer lines ────────────────
  for (const l of LABELS) {
    if (l.inset) continue; // insets handled above

    // Pointer line
    svg.appendChild(el('line', {
      x1: l.lx + (l.align === 'start' ? 90 : -90),
      y1: l.ly + 5,
      x2: l.px,
      y2: l.py,
      stroke: '#7a6a4a',
      'stroke-width': 1.2,
    }));

    // Small dot at pointer end
    svg.appendChild(el('circle', {
      cx: l.px,
      cy: l.py,
      r: 4,
      fill: '#c0582a',
      stroke: '#fff',
      'stroke-width': 1.5,
    }));

    // Label text with background pill
    const textWidth = l.name.length * 8.5 + 20;
    const pillX = l.align === 'start' ? l.lx : l.lx - textWidth;
    svg.appendChild(el('rect', {
      x: pillX,
      y: l.ly - 4,
      width: textWidth,
      height: 22,
      rx: 11,
      fill: '#fffaf0',
      stroke: '#7a6a4a',
      'stroke-width': 1,
      opacity: 0.95,
    }));

    svg.appendChild(el('text', {
      x: l.lx,
      y: l.ly + 12,
      'text-anchor': l.align,
      'font-family': 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
      'font-size': 11,
      'font-weight': 700,
      'letter-spacing': 1.5,
      fill: '#2a241a',
    }, l.name));
  }

  container.appendChild(svg);

  // ── API ────────────────────────────────────────────────
  return {
    element: svg,
    show() {
      svg.style.pointerEvents = 'none';
      // GSAP-like manual fade — but we can't import gsap here, so use
      // a simple CSS transition
      svg.style.transition = 'opacity 0.8s ease';
      requestAnimationFrame(() => { svg.style.opacity = '1'; });
    },
    hide() {
      svg.style.transition = 'opacity 0.6s ease';
      svg.style.opacity = '0';
    },
    dispose() {
      svg.remove();
    },
  };
}
/* ============================================================
   ICON CHESS — Obsidian Atelier Shaded Staunton Pieces (SVG)
   Classic Staunton silhouettes in satin ceramic-ivory & honed
   obsidian-ebony with chamfered brushed-brass base collars.
   Uses unique per-call gradient IDs — zero collisions.
   Serves as 2D Performance fallback, captured rows, promo modal,
   and Daily Challenge preview.
   ============================================================ */

(function (global) {
  'use strict';

  let seq = 0;

  const PATHS = {
    k: {
      base: 'M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z',
      head: 'M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5',
      cross: 'M22.5 11.63V6M20 8.2h5',
      ribs: 'M11.5 30c5.5-2.8 15.5-2.8 21 0M11.5 33.5c5.5-2.8 15.5-2.8 21 0M11.5 37c5.5-2.8 15.5-2.8 21 0',
      collar: 'M11.5 36.8c5.5 2.8 15.5 2.8 21 0',
    },
    q: {
      base: 'M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z',
      body: 'M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z',
      ribs: 'M11 38.4a35 35 1 0 0 23 0M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0',
      circles: [[6,12,2.1],[14,9,2.1],[22.5,8,2.3],[31,9,2.1],[39,12,2.1]],
      collar: 'M11.2 37.8a34 34 0 0 0 22.6 0',
    },
    r: {
      body: 'M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5L31 17v12.5l1.5 2.5h-20l1.5-2.5V17L11 14z',
      ribs: 'M11 14h23M14 17h17M14 29.5h17M12 35.8h21',
      collar: 'M9.4 37.8h26.2',
    },
    b: {
      base: 'M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z',
      body: 'M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z',
      orb: [22.5, 8.2, 2.5],
      ribs: 'M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5',
      collar: 'M15.2 31.8c2.6 1.7 12 1.7 14.6 0',
    },
    n: {
      body: 'M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21',
      head: 'M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3',
      ribs: 'M15.2 36.2h22.2',
      collar: 'M15.2 38.6h22.6',
    },
    p: {
      body: 'M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z',
      ribs: 'M13.4 35.8c4.5-1.1 13.7-1.1 18.2 0',
      collar: 'M11.6 38.9h21.8',
    },
  };

  function getPieceSVG(type, color) {
    const id = 'icp' + (++seq);
    const isW = color === 'w';
    const d = PATHS[type];
    if (!d) return '';

    const fillMain = `url(#${id}_b)`;
    const strokeMain = isW ? '#3B2F22' : '#0E1015';
    const strokeW = isW ? '1.35' : '1.25';
    const ribColor = isW ? 'rgba(92,70,46,0.55)' : 'rgba(182,198,220,0.48)';
    const eyeColor = isW ? '#2E2318' : '#E6C98C';

    const defs = `<defs>
      <linearGradient id="${id}_b" x1="18%" y1="6%" x2="88%" y2="96%">
        ${isW
          ? `<stop offset="0%" stop-color="#FFFDF8"/><stop offset="42%" stop-color="#F2E9D8"/><stop offset="78%" stop-color="#D7C7AC"/><stop offset="100%" stop-color="#B9A383"/>`
          : `<stop offset="0%" stop-color="#565D6D"/><stop offset="30%" stop-color="#2D313C"/><stop offset="72%" stop-color="#1A1C23"/><stop offset="100%" stop-color="#0E0F14"/>`}
      </linearGradient>
      <linearGradient id="${id}_c" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="${isW ? '#8F6E36' : '#6A522C'}"/>
        <stop offset="45%" stop-color="${isW ? '#EDD197' : '#C8A361'}"/>
        <stop offset="100%" stop-color="${isW ? '#7D5E2C' : '#584222'}"/>
      </linearGradient>
    </defs>`;

    let shapes = '';
    if (type === 'k') {
      shapes = `<path d="${d.cross}" fill="none" stroke="${strokeMain}" stroke-width="2.1" stroke-linecap="round"/>
        <path d="${d.head}" fill="${fillMain}" stroke="${strokeMain}" stroke-width="${strokeW}" stroke-linejoin="round"/>
        <path d="${d.base}" fill="${fillMain}" stroke="${strokeMain}" stroke-width="${strokeW}" stroke-linejoin="round"/>
        <path d="${d.ribs}" fill="none" stroke="${ribColor}" stroke-width="1.05" stroke-linecap="round"/>
        <path d="${d.collar}" fill="none" stroke="url(#${id}_c)" stroke-width="1.9" stroke-linecap="round"/>`;
    } else if (type === 'q') {
      const orbs = d.circles.map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}_c)" stroke="${strokeMain}" stroke-width="1.15"/>`).join('');
      shapes = `<path d="${d.base}" fill="${fillMain}" stroke="${strokeMain}" stroke-width="${strokeW}" stroke-linejoin="round"/>
        <path d="${d.body}" fill="${fillMain}" stroke="${strokeMain}" stroke-width="${strokeW}" stroke-linejoin="round"/>
        <path d="${d.ribs}" fill="none" stroke="${ribColor}" stroke-width="1.05"/>
        <path d="${d.collar}" fill="none" stroke="url(#${id}_c)" stroke-width="1.9" stroke-linecap="round"/>${orbs}`;
    } else if (type === 'r') {
      shapes = `<path d="${d.body}" fill="${fillMain}" stroke="${strokeMain}" stroke-width="${strokeW}" stroke-linejoin="round"/>
        <path d="${d.ribs}" fill="none" stroke="${ribColor}" stroke-width="1.05"/>
        <path d="${d.collar}" fill="none" stroke="url(#${id}_c)" stroke-width="2" stroke-linecap="round"/>`;
    } else if (type === 'b') {
      const [cx, cy, r] = d.orb;
      shapes = `<path d="${d.base}" fill="${fillMain}" stroke="${strokeMain}" stroke-width="${strokeW}" stroke-linejoin="round"/>
        <path d="${d.body}" fill="${fillMain}" stroke="${strokeMain}" stroke-width="${strokeW}" stroke-linejoin="round"/>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}_c)" stroke="${strokeMain}" stroke-width="1.15"/>
        <path d="${d.ribs}" fill="none" stroke="${ribColor}" stroke-width="1.2" stroke-linecap="round"/>
        <path d="${d.collar}" fill="none" stroke="url(#${id}_c)" stroke-width="1.8" stroke-linecap="round"/>`;
    } else if (type === 'n') {
      shapes = `<path d="${d.body}" fill="${fillMain}" stroke="${strokeMain}" stroke-width="${strokeW}" stroke-linejoin="round"/>
        <path d="${d.head}" fill="${fillMain}" stroke="${strokeMain}" stroke-width="${strokeW}" stroke-linejoin="round"/>
        <circle cx="9.6" cy="25.5" r="0.7" fill="${eyeColor}"/>
        <ellipse cx="14.5" cy="15.6" rx="0.65" ry="1.35" transform="rotate(28 14.5 15.6)" fill="${eyeColor}"/>
        <path d="${d.ribs}" fill="none" stroke="${ribColor}" stroke-width="1.05"/>
        <path d="${d.collar}" fill="none" stroke="url(#${id}_c)" stroke-width="2" stroke-linecap="round"/>`;
    } else {
      shapes = `<path d="${d.body}" fill="${fillMain}" stroke="${strokeMain}" stroke-width="${strokeW}" stroke-linejoin="round"/>
        <path d="${d.ribs}" fill="none" stroke="${ribColor}" stroke-width="1.05"/>
        <path d="${d.collar}" fill="none" stroke="url(#${id}_c)" stroke-width="1.95" stroke-linecap="round"/>`;
    }

    return `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg">${defs}${shapes}</svg>`;
  }

  global.IconPieces = { getPieceSVG };
})(window);

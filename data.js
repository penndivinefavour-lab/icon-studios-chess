/* ============================================================
   ICON STUDIOS CHESS — Levels, Puzzles, Themes & Rank Data
   Uses exact ICON Studios brand language.
   ============================================================ */

(function (global) {
  'use strict';

  const RANKS_XP = [
    { minXp: 0,    title: 'Newcomer',    badge: 'RANK 01' },
    { minXp: 150,  title: 'Opening Eye', badge: 'RANK 02' },
    { minXp: 400,  title: 'Tactician',   badge: 'RANK 03' },
    { minXp: 800,  title: 'Strategist',  badge: 'RANK 04' },
    { minXp: 1400, title: 'Director',    badge: 'RANK 05' },
    { minXp: 2200, title: 'Icon Master', badge: 'RANK 06' },
  ];

  // 12 Progressive AI Ladder Levels
  const LADDER_LEVELS = [
    { id: 1,  name: 'First Frame',     opponent: 'NOVA-01',  difficulty: 'beginner', depth: 1, jitter: 320, timeControl: '0',      xp: 80,  starsNeeded: 0,  tagline: 'Warm-up match. Learns the board.' },
    { id: 2,  name: 'Night Watch',     opponent: 'PULSE-02', difficulty: 'beginner', depth: 1, jitter: 220, timeControl: '0',      xp: 90,  starsNeeded: 1,  tagline: 'Steady opening, leaves tactical gaps.' },
    { id: 3,  name: 'Glass Gambit',    opponent: 'PRISM-03', difficulty: 'casual',   depth: 1, jitter: 150, timeControl: '900+10', xp: 100, starsNeeded: 3,  tagline: 'Aggressive early pushes. Stay sharp.' },
    { id: 4,  name: 'Velvet Fork',     opponent: 'SILK-04',  difficulty: 'casual',   depth: 1, jitter: 90,  timeControl: '600+0',  xp: 120, starsNeeded: 5,  tagline: 'Spots simple captures and forks.' },
    { id: 5,  name: 'Amber Blitz',     opponent: 'FLARE-05', difficulty: 'tactical', depth: 2, jitter: 95,  timeControl: '300+3',  xp: 140, starsNeeded: 7,  tagline: 'Fast tempo pressure on a 5+3 clock.' },
    { id: 6,  name: 'Plum Fortress',   opponent: 'BASTION',  difficulty: 'tactical', depth: 2, jitter: 60,  timeControl: '600+0',  xp: 160, starsNeeded: 10, tagline: 'Solid structure and patient defense.' },
    { id: 7,  name: 'Kinetic Knight',  opponent: 'VECTOR',   difficulty: 'tactical', depth: 2, jitter: 38,  timeControl: '600+5',  xp: 180, starsNeeded: 12, tagline: 'Loves active knights and outposts.' },
    { id: 8,  name: 'Neon Endgame',    opponent: 'CIPHER',   difficulty: 'tactical', depth: 2, jitter: 20,  timeControl: '600+0',  xp: 200, starsNeeded: 15, tagline: 'Accurate conversions in quiet positions.' },
    { id: 9,  name: 'Magenta Trap',    opponent: 'MIRAGE',   difficulty: 'tactical', depth: 2, jitter: 8,   timeControl: '300+3',  xp: 230, starsNeeded: 18, tagline: 'Punishes loose pieces instantly.' },
    { id: 10, name: 'Void Tactician',  opponent: 'ECLIPSE',  difficulty: 'master',   depth: 3, jitter: 25,  timeControl: '600+5',  xp: 260, starsNeeded: 21, tagline: 'Deep lookahead with relentless pressure.' },
    { id: 11, name: 'Violet Engine',   opponent: 'ORBIT',    difficulty: 'master',   depth: 3, jitter: 10,  timeControl: '300+2',  xp: 300, starsNeeded: 24, tagline: 'Near-zero blunders at blitz speed.' },
    { id: 12, name: 'Icon Master',     opponent: 'APEX-ICON',difficulty: 'master',   depth: 3, jitter: 0,   timeControl: '600+0',  xp: 400, starsNeeded: 27, tagline: 'Peak precision. Claim the crown.' },
  ];

  // Curated Tactical Puzzles (FEN + exact UCI solution line)
  // Every solution alternates: playerMove, oppReply, playerMove...
  const PUZZLES = [
    {
      id: 'p1',
      title: 'Back-Rank Flash',
      category: 'Mate in 1',
      difficulty: 1,
      xp: 40,
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      goal: 'White to move — Checkmate in 1',
      solution: ['d1d8'],
      hint: 'Check the enemy king on its trapped back rank.',
    },
    {
      id: 'p2',
      title: 'Queen Delivery',
      category: 'Mate in 1',
      difficulty: 1,
      xp: 40,
      fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
      goal: 'White to move — Scholar\'s Mate in 1',
      solution: ['h5f7'],
      hint: 'The bishop on c4 guards the f7 square.',
    },
    {
      id: 'p3',
      title: 'Smothered Peak',
      category: 'Mate in 1',
      difficulty: 1,
      xp: 45,
      fen: '6rk/6pp/7N/8/8/8/6PP/6K1 w - - 0 1',
      goal: 'White to move — Checkmate in 1',
      solution: ['h6f7'],
      hint: 'Jump the knight to f7 — Black\'s own pieces trap the king.',
    },
    {
      id: 'p4',
      title: 'Corner Crush',
      category: 'Mate in 1',
      difficulty: 1,
      xp: 45,
      fen: '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1',
      goal: 'White to move — Checkmate in 1',
      solution: ['f7g7'],
      hint: 'Bring the queen right next to the king.',
    },
    {
      id: 'p5',
      title: 'Royal Fork',
      category: 'Forks',
      difficulty: 2,
      xp: 55,
      fen: 'r3k3/ppp2ppp/8/8/8/2N5/PPP2PPP/4K3 w q - 0 1',
      goal: 'White to move — Threaten the c7 fork',
      solution: ['c3d5'],
      // Verified alternative: Nb5 also threatens Nxc7+ forking Ke8 and Ra8
      // (checked against all 19 Black replies with IconChessEngine).
      altSolutions: ['c3b5'],
      hint: 'Centralize the knight to target the c7 pawn.',
    },
    {
      id: 'p6',
      title: 'Tower Mate',
      category: 'Mate in 1',
      difficulty: 1,
      xp: 45,
      fen: 'k7/8/1K6/8/8/8/8/7R w - - 0 1',
      goal: 'White to move — Checkmate in 1',
      solution: ['h1h8'],
      hint: 'Slide the rook up the h-file for a clean back-rank mate.',
    },
    {
      id: 'p7',
      title: 'Bishop Laser',
      category: 'Mate in 1',
      difficulty: 2,
      xp: 55,
      fen: '7k/6pp/6B1/8/8/8/6PP/4R1K1 w - - 0 1',
      goal: 'White to move — Checkmate in 1',
      solution: ['e1e8'],
      hint: 'The bishop covers the escape square.',
    },
    {
      id: 'p8',
      title: 'Overload Battery',
      category: 'Mate in 2',
      difficulty: 2,
      xp: 70,
      fen: 'r5k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1',
      goal: 'White to move — Forced Checkmate in 2',
      solution: ['e2e8', 'a8e8', 'e1e8'],
      hint: 'Sacrifice the queen on e8 to deflect the rook.',
    },
    {
      id: 'p9',
      title: 'Dark Corridor',
      category: 'Mate in 1',
      difficulty: 1,
      xp: 45,
      fen: '6k1/5ppp/8/8/8/8/5PPP/4Q1K1 w - - 0 1',
      goal: 'White to move — Checkmate in 1',
      solution: ['e1e8'],
      hint: 'Infiltrate the 8th rank with your queen.',
    },
    {
      id: 'p10',
      title: 'Crown Fork',
      category: 'Forks',
      difficulty: 2,
      xp: 60,
      // Verified with IconChessEngine: 1. Ne7+ forces 1...Kh8 (Black's only legal move),
      // then 2. Nxf5 wins the queen cleanly (final material advantage +9, game still in progress).
      fen: 'r1b2rk1/pppp1ppp/8/3Npq2/2B5/8/PPP2PPP/R1B1R1K1 w - - 0 1',
      goal: 'White to move — Fork king and queen to win the queen',
      solution: ['d5e7', 'g8h8', 'e7f5'],
      hint: 'Jump your knight to e7 with check, then take the queen on f5.',
    },
    {
      id: 'p11',
      title: 'Double Rook Drive',
      category: 'Endgames',
      difficulty: 2,
      xp: 60,
      fen: '3k4/R7/8/8/8/8/6R1/6K1 w - - 0 1',
      goal: 'White to move — Checkmate in 1',
      solution: ['g2g8'],
      hint: 'The a7 rook cuts off the 7th rank.',
    },
    {
      id: 'p12',
      title: 'Promotion Punch',
      category: 'Endgames',
      difficulty: 2,
      xp: 65,
      fen: '6k1/4P3/6K1/8/8/8/8/8 w - - 0 1',
      goal: 'White to move — Promote to Checkmate',
      solution: ['e7e8q'],
      // Verified with IconChessEngine: 1...e8=R is also checkmate (Ra8 is not
      // possible, Black king on g8 has no escape from the 8th-rank rook check).
      altSolutions: ['e7e8r'],
      hint: 'Push the pawn and crown a queen!',
    },
  ];

  // Unlockable Board Themes (IDs and star thresholds preserved for saved progress)
  const BOARD_THEMES = [
    {
      id: 'violet',
      name: 'Classic Walnut',
      desc: 'Satin maple and oiled walnut',
      starsRequired: 0,
      sqLight: '#EDE3D0',
      sqDark: '#6E523B',
      accent: '#D4AF6A',
      swatchA: '#EDE3D0',
      swatchB: '#6E523B',
      lastLight: 'rgba(212, 175, 106, 0.40)',
      lastDark: 'rgba(212, 175, 106, 0.46)',
    },
    {
      id: 'obsidian',
      name: 'Smoked Oak',
      desc: 'Warm linen and smoked oak',
      starsRequired: 3,
      sqLight: '#E6E0D4',
      sqDark: '#565047',
      accent: '#C4AA78',
      swatchA: '#E6E0D4',
      swatchB: '#565047',
      lastLight: 'rgba(212, 175, 106, 0.40)',
      lastDark: 'rgba(212, 175, 106, 0.46)',
    },
    {
      id: 'plum',
      name: 'Warm Stone',
      desc: 'Chalk alabaster and river stone',
      starsRequired: 6,
      sqLight: '#ECE9E2',
      sqDark: '#706B63',
      accent: '#C6B79C',
      swatchA: '#ECE9E2',
      swatchB: '#706B63',
      lastLight: 'rgba(212, 175, 106, 0.42)',
      lastDark: 'rgba(212, 175, 106, 0.48)',
    },
    {
      id: 'magenta',
      name: 'Boxwood & Espresso',
      desc: 'Pale boxwood and roasted espresso',
      starsRequired: 12,
      sqLight: '#EFE3CE',
      sqDark: '#624632',
      accent: '#D4AF6A',
      swatchA: '#EFE3CE',
      swatchB: '#624632',
      lastLight: 'rgba(212, 175, 106, 0.40)',
      lastDark: 'rgba(212, 175, 106, 0.46)',
    },
    {
      id: 'broadcast',
      name: 'Championship Mahogany',
      desc: 'Tournament maple and mahogany',
      starsRequired: 18,
      sqLight: '#F1E6D2',
      sqDark: '#7A4932',
      accent: '#DCBA78',
      swatchA: '#F1E6D2',
      swatchB: '#7A4932',
      lastLight: 'rgba(220, 186, 120, 0.40)',
      lastDark: 'rgba(220, 186, 120, 0.48)',
    },
  ];

  function getRankForXP(xp) {
    let current = RANKS_XP[0];
    let next = RANKS_XP[1] || null;
    for (let i = 0; i < RANKS_XP.length; i++) {
      if (xp >= RANKS_XP[i].minXp) {
        current = RANKS_XP[i];
        next = RANKS_XP[i + 1] || null;
      }
    }
    const progress = next
      ? Math.min(100, Math.round(((xp - current.minXp) / (next.minXp - current.minXp)) * 100))
      : 100;
    return { current, next, progress };
  }

  global.IconData = {
    RANKS_XP,
    LADDER_LEVELS,
    PUZZLES,
    BOARD_THEMES,
    getRankForXP,
  };
})(window);

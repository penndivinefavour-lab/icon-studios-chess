// ICON CHESS — FIDE 2023 Laws of Chess Server Arbiter
// Supplements the byte-identical engine.js without modifying it:
//  - Art. 6.9: Timeout mating material check
//  - Art. 9.2 / 9.3: Claimable threefold repetition & 50-move rule
//  - Art. 9.6: Automatic fivefold repetition & 75-move rule (checkmate takes precedence)

export const WHITE = 'w';
export const BLACK = 'b';

export function opp(color) {
  return color === WHITE ? BLACK : WHITE;
}

export function hasMatingMaterial(board, color) {
  const mine = [];
  const oppPieces = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.type === 'k') continue;
      const entry = { type: p.type, sqColor: (r + c) % 2 };
      if (p.color === color) mine.push(entry);
      else oppPieces.push(entry);
    }
  }
  if (mine.length === 0) return false;
  if (mine.some((p) => p.type === 'q' || p.type === 'r' || p.type === 'p')) return true;
  if (mine.length >= 2) {
    const allSameColorBishops = mine.every((p) => p.type === 'b' && p.sqColor === mine[0].sqColor);
    if (!allSameColorBishops) return true;
    return oppPieces.some(
      (p) => p.type === 'p' || p.type === 'n' || p.type === 'r' || p.type === 'q' ||
        (p.type === 'b' && p.sqColor !== mine[0].sqColor)
    );
  }
  if (mine[0].type === 'n') return oppPieces.some((p) => p.type !== 'k');
  if (mine[0].type === 'b') {
    return oppPieces.some((p) => p.type === 'n' || p.type === 'p' || (p.type === 'b' && p.sqColor !== mine[0].sqColor));
  }
  return false;
}

// Recompute exact repetition & claimable/automatic draw state from engine history.
export function evaluatePositionState(engine) {
  const legal = engine.getLegalMoves(engine.turn);
  const check = engine.inCheck(engine.turn);

  // Checkmate / Stalemate always take precedence (Art. 9.6 note)
  if (legal.length === 0) {
    if (check) {
      return {
        over: true,
        type: 'checkmate',
        winner: opp(engine.turn),
        reason: `Checkmate! ${opp(engine.turn) === WHITE ? 'White' : 'Black'} wins`,
        claimableDraw: null,
      };
    }
    return {
      over: true,
      type: 'stalemate',
      winner: null,
      reason: 'Draw by stalemate',
      claimableDraw: null,
    };
  }

  // Insufficient material (Art. 5.2.2)
  if (engine.isInsufficientMaterial()) {
    return {
      over: true,
      type: 'draw',
      winner: null,
      reason: 'Draw by insufficient material',
      claimableDraw: null,
    };
  }

  const key = engine.positionKey();
  const reps = engine.positionCounts.get(key) || 0;

  // Automatic FIDE Art. 9.6 draws
  if (reps >= 5) {
    return {
      over: true,
      type: 'draw',
      winner: null,
      reason: 'Draw by fivefold repetition (FIDE Art. 9.6.1)',
      claimableDraw: null,
    };
  }
  if (engine.halfMove >= 150) {
    return {
      over: true,
      type: 'draw',
      winner: null,
      reason: 'Draw by 75-move rule (FIDE Art. 9.6.2)',
      claimableDraw: null,
    };
  }

  // Claimable FIDE Art. 9.2 / 9.3 draws
  let claimableDraw = null;
  if (reps >= 3) claimableDraw = 'threefold';
  else if (engine.halfMove >= 100) claimableDraw = 'fifty';

  return {
    over: false,
    inCheck: check,
    turn: engine.turn,
    claimableDraw,
  };
}

export function resolveTimeout(board, flaggedColor) {
  const opponent = opp(flaggedColor);
  if (!hasMatingMaterial(board, opponent)) {
    return {
      over: true,
      type: 'draw',
      winner: null,
      reason: 'Draw on time — insufficient mating material (FIDE Art. 6.9)',
    };
  }
  return {
    over: true,
    type: 'timeout',
    winner: opponent,
    reason: `${opponent === WHITE ? 'White' : 'Black'} wins on time`,
  };
}

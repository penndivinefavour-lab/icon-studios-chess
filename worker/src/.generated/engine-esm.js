// AUTO-GENERATED FROM BYTE-IDENTICAL engine.js (fc2d7b0328c10b6b1f455ec853e8c76f60afc89cd61af64a4ce18a4d7b813107)
const __scope = {};
const __run = function(window) {
/* ============================================================
   ICON STUDIOS CHESS — Full Legal Chess Engine & AI
   FIDE rules: castling, en passant, promotion, check/checkmate,
   stalemate, threefold repetition, 50-move, insufficient material.
   Includes SAN notation, PGN export, and alpha-beta AI.
   ============================================================ */

(function (global) {
  'use strict';

  const WHITE = 'w';
  const BLACK = 'b';
  const EMPTY = null;

  const PIECE_VALUES = {
    p: 100,
    n: 320,
    b: 330,
    r: 500,
    q: 900,
    k: 20000,
  };

  // Piece-square tables from White's perspective (row 0 = rank 8, row 7 = rank 1)
  const PST = {
    p: [
      [0,  0,  0,  0,  0,  0,  0,  0],
      [50, 50, 50, 50, 50, 50, 50, 50],
      [10, 10, 20, 30, 30, 20, 10, 10],
      [5,  5, 10, 27, 27, 10,  5,  5],
      [0,  0,  0, 24, 24,  0,  0,  0],
      [5, -5,-10,  0,  0,-10, -5,  5],
      [5, 10, 10,-20,-20, 10, 10,  5],
      [0,  0,  0,  0,  0,  0,  0,  0],
    ],
    n: [
      [-50,-40,-30,-30,-30,-30,-40,-50],
      [-40,-20,  0,  0,  0,  0,-20,-40],
      [-30,  0, 10, 15, 15, 10,  0,-30],
      [-30,  5, 15, 20, 20, 15,  5,-30],
      [-30,  0, 15, 20, 20, 15,  0,-30],
      [-30,  5, 10, 15, 15, 10,  5,-30],
      [-40,-20,  0,  5,  5,  0,-20,-40],
      [-50,-40,-30,-30,-30,-30,-40,-50],
    ],
    b: [
      [-20,-10,-10,-10,-10,-10,-10,-20],
      [-10,  0,  0,  0,  0,  0,  0,-10],
      [-10,  0,  5, 10, 10,  5,  0,-10],
      [-10,  5,  5, 10, 10,  5,  5,-10],
      [-10,  0, 10, 10, 10, 10,  0,-10],
      [-10, 10, 10, 10, 10, 10, 10,-10],
      [-10,  5,  0,  0,  0,  0,  5,-10],
      [-20,-10,-10,-10,-10,-10,-10,-20],
    ],
    r: [
      [0,  0,  0,  0,  0,  0,  0,  0],
      [5, 10, 10, 10, 10, 10, 10,  5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [-5,  0,  0,  0,  0,  0,  0, -5],
      [0,  0,  0,  5,  5,  0,  0,  0],
    ],
    q: [
      [-20,-10,-10, -5, -5,-10,-10,-20],
      [-10,  0,  0,  0,  0,  0,  0,-10],
      [-10,  0,  5,  5,  5,  5,  0,-10],
      [-5,  0,  5,  5,  5,  5,  0, -5],
      [0,  0,  5,  5,  5,  5,  0, -5],
      [-10,  5,  5,  5,  5,  5,  0,-10],
      [-10,  0,  5,  0,  0,  0,  0,-10],
      [-20,-10,-10, -5, -5,-10,-10,-20],
    ],
    k: [
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-30,-40,-40,-50,-50,-40,-40,-30],
      [-20,-30,-30,-40,-40,-30,-30,-20],
      [-10,-20,-20,-20,-20,-20,-20,-10],
      [20, 20,  0,  0,  0,  0, 20, 20],
      [20, 30, 10,  0,  0, 10, 30, 20],
    ],
    k_end: [
      [-50,-40,-30,-20,-20,-30,-40,-50],
      [-30,-20,-10,  0,  0,-10,-20,-30],
      [-30,-10, 20, 30, 30, 20,-10,-30],
      [-30,-10, 30, 40, 40, 30,-10,-30],
      [-30,-10, 30, 40, 40, 30,-10,-30],
      [-30,-10, 20, 30, 30, 20,-10,-30],
      [-30,-30,  0,  0,  0,  0,-30,-30],
      [-50,-30,-30,-30,-30,-30,-30,-50],
    ],
  };

  const FILES = 'abcdefgh';
  const RANKS = '87654321';

  function coordToAlg(r, c) {
    return FILES[c] + RANKS[r];
  }

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  function opp(color) {
    return color === WHITE ? BLACK : WHITE;
  }

  class ChessEngine {
    constructor() {
      this.reset();
    }

    reset() {
      this.board = Array.from({ length: 8 }, () => Array(8).fill(EMPTY));
      const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
      for (let c = 0; c < 8; c++) {
        this.board[0][c] = { type: back[c], color: BLACK };
        this.board[1][c] = { type: 'p', color: BLACK };
        this.board[6][c] = { type: 'p', color: WHITE };
        this.board[7][c] = { type: back[c], color: WHITE };
      }
      this.turn = WHITE;
      this.castling = { wK: true, wQ: true, bK: true, bQ: true };
      this.enPassant = null; // { r, c } or null
      this.halfMove = 0;
      this.fullMove = 1;
      this.history = [];
      this.positionCounts = new Map();
      this.recordPosition();
    }

    loadFEN(fen) {
      const parts = fen.trim().split(/\s+/);
      const placement = parts[0];
      const active = parts[1] || WHITE;
      const castlingStr = parts[2] || '-';
      const epStr = parts[3] || '-';
      const half = parseInt(parts[4] || '0', 10);
      const full = parseInt(parts[5] || '1', 10);

      this.board = Array.from({ length: 8 }, () => Array(8).fill(EMPTY));
      const rows = placement.split('/');
      for (let r = 0; r < 8; r++) {
        let c = 0;
        for (const ch of rows[r] || '') {
          if (ch >= '1' && ch <= '8') {
            c += parseInt(ch, 10);
          } else {
            const color = ch === ch.toUpperCase() ? WHITE : BLACK;
            this.board[r][c] = { type: ch.toLowerCase(), color };
            c++;
          }
        }
      }

      this.turn = active === 'b' ? BLACK : WHITE;
      this.castling = {
        wK: castlingStr.includes('K'),
        wQ: castlingStr.includes('Q'),
        bK: castlingStr.includes('k'),
        bQ: castlingStr.includes('q'),
      };
      if (epStr !== '-' && epStr.length === 2) {
        const epC = FILES.indexOf(epStr[0]);
        const epR = RANKS.indexOf(epStr[1]);
        this.enPassant = epC >= 0 && epR >= 0 ? { r: epR, c: epC } : null;
      } else {
        this.enPassant = null;
      }
      this.halfMove = Number.isNaN(half) ? 0 : half;
      this.fullMove = Number.isNaN(full) ? 1 : full;
      this.history = [];
      this.positionCounts = new Map();
      this.recordPosition();
    }

    toFEN() {
      let s = '';
      for (let r = 0; r < 8; r++) {
        let empty = 0;
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (!p) {
            empty++;
          } else {
            if (empty) { s += empty; empty = 0; }
            s += p.color === WHITE ? p.type.toUpperCase() : p.type;
          }
        }
        if (empty) s += empty;
        if (r < 7) s += '/';
      }
      const cr =
        (this.castling.wK ? 'K' : '') +
        (this.castling.wQ ? 'Q' : '') +
        (this.castling.bK ? 'k' : '') +
        (this.castling.bQ ? 'q' : '');
      const ep = this.enPassant ? coordToAlg(this.enPassant.r, this.enPassant.c) : '-';
      return `${s} ${this.turn} ${cr || '-'} ${ep} ${this.halfMove} ${this.fullMove}`;
    }

    moveUCI(uci) {
      if (!uci || uci.length < 4) return null;
      const fromC = FILES.indexOf(uci[0]);
      const fromR = RANKS.indexOf(uci[1]);
      const toC = FILES.indexOf(uci[2]);
      const toR = RANKS.indexOf(uci[3]);
      const promo = uci[4] ? uci[4].toLowerCase() : 'q';
      if (fromC < 0 || fromR < 0 || toC < 0 || toR < 0) return null;
      return this.move(fromR, fromC, toR, toC, promo);
    }

    cloneBoard() {
      return this.board.map((row) =>
        row.map((sq) => (sq ? { type: sq.type, color: sq.color } : null))
      );
    }

    positionKey() {
      let s = '';
      for (let r = 0; r < 8; r++) {
        let empty = 0;
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (!p) {
            empty++;
          } else {
            if (empty) {
              s += empty;
              empty = 0;
            }
            s += p.color === WHITE ? p.type.toUpperCase() : p.type;
          }
        }
        if (empty) s += empty;
        if (r < 7) s += '/';
      }
      const cr =
        (this.castling.wK ? 'K' : '') +
        (this.castling.wQ ? 'Q' : '') +
        (this.castling.bK ? 'k' : '') +
        (this.castling.bQ ? 'q' : '');
      const ep = this.enPassant ? coordToAlg(this.enPassant.r, this.enPassant.c) : '-';
      return `${s} ${this.turn} ${cr || '-'} ${ep}`;
    }

    recordPosition() {
      const key = this.positionKey();
      this.positionCounts.set(key, (this.positionCounts.get(key) || 0) + 1);
    }

    findKing(color) {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (p && p.type === 'k' && p.color === color) return { r, c };
        }
      }
      return null;
    }

    isSquareAttacked(r, c, byColor) {
      // Pawns
      const pawnDir = byColor === WHITE ? 1 : -1;
      const pr = r + pawnDir;
      if (inBounds(pr, c - 1)) {
        const p = this.board[pr][c - 1];
        if (p && p.color === byColor && p.type === 'p') return true;
      }
      if (inBounds(pr, c + 1)) {
        const p = this.board[pr][c + 1];
        if (p && p.color === byColor && p.type === 'p') return true;
      }

      // Knights
      const knightOffsets = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1],
      ];
      for (const [dr, dc] of knightOffsets) {
        const nr = r + dr, nc = c + dc;
        if (inBounds(nr, nc)) {
          const p = this.board[nr][nc];
          if (p && p.color === byColor && p.type === 'n') return true;
        }
      }

      // Bishops / Queens (diagonals)
      const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
      for (const [dr, dc] of diagDirs) {
        let nr = r + dr, nc = c + dc;
        while (inBounds(nr, nc)) {
          const p = this.board[nr][nc];
          if (p) {
            if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
            break;
          }
          nr += dr;
          nc += dc;
        }
      }

      // Rooks / Queens (orthogonals)
      const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (const [dr, dc] of orthoDirs) {
        let nr = r + dr, nc = c + dc;
        while (inBounds(nr, nc)) {
          const p = this.board[nr][nc];
          if (p) {
            if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
            break;
          }
          nr += dr;
          nc += dc;
        }
      }

      // King
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr, nc = c + dc;
          if (inBounds(nr, nc)) {
            const p = this.board[nr][nc];
            if (p && p.color === byColor && p.type === 'k') return true;
          }
        }
      }

      return false;
    }

    inCheck(color) {
      const k = this.findKing(color);
      if (!k) return false;
      return this.isSquareAttacked(k.r, k.c, opp(color));
    }

    generatePseudoMoves(color) {
      const moves = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const piece = this.board[r][c];
          if (!piece || piece.color !== color) continue;

          if (piece.type === 'p') {
            const dir = color === WHITE ? -1 : 1;
            const startRow = color === WHITE ? 6 : 1;
            const promoRow = color === WHITE ? 0 : 7;

            // Single forward
            const nr = r + dir;
            if (inBounds(nr, c) && !this.board[nr][c]) {
              if (nr === promoRow) {
                for (const promo of ['q', 'r', 'b', 'n']) {
                  moves.push({ fromR: r, fromC: c, toR: nr, toC: c, piece: 'p', color, promotion: promo });
                }
              } else {
                moves.push({ fromR: r, fromC: c, toR: nr, toC: c, piece: 'p', color });
                // Double forward
                if (r === startRow && !this.board[r + dir * 2][c]) {
                  moves.push({ fromR: r, fromC: c, toR: r + dir * 2, toC: c, piece: 'p', color, doublePush: true });
                }
              }
            }

            // Captures & en passant
            for (const dc of [-1, 1]) {
              const nc = c + dc;
              if (!inBounds(nr, nc)) continue;
              const target = this.board[nr][nc];
              if (target && target.color !== color) {
                if (nr === promoRow) {
                  for (const promo of ['q', 'r', 'b', 'n']) {
                    moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, piece: 'p', color, captured: target.type, promotion: promo });
                  }
                } else {
                  moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, piece: 'p', color, captured: target.type });
                }
              } else if (this.enPassant && this.enPassant.r === nr && this.enPassant.c === nc) {
                moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, piece: 'p', color, captured: 'p', enPassant: true });
              }
            }
          } else if (piece.type === 'n') {
            const offsets = [
              [-2, -1], [-2, 1], [-1, -2], [-1, 2],
              [1, -2], [1, 2], [2, -1], [2, 1],
            ];
            for (const [dr, dc] of offsets) {
              const nr = r + dr, nc = c + dc;
              if (!inBounds(nr, nc)) continue;
              const target = this.board[nr][nc];
              if (!target || target.color !== color) {
                moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, piece: 'n', color, captured: target ? target.type : undefined });
              }
            }
          } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
            const dirs = [];
            if (piece.type === 'b' || piece.type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
            if (piece.type === 'r' || piece.type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
            for (const [dr, dc] of dirs) {
              let nr = r + dr, nc = c + dc;
              while (inBounds(nr, nc)) {
                const target = this.board[nr][nc];
                if (!target) {
                  moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, piece: piece.type, color });
                } else {
                  if (target.color !== color) {
                    moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, piece: piece.type, color, captured: target.type });
                  }
                  break;
                }
                nr += dr;
                nc += dc;
              }
            }
          } else if (piece.type === 'k') {
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const nr = r + dr, nc = c + dc;
                if (!inBounds(nr, nc)) continue;
                const target = this.board[nr][nc];
                if (!target || target.color !== color) {
                  moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, piece: 'k', color, captured: target ? target.type : undefined });
                }
              }
            }

            // Castling
            const homeRow = color === WHITE ? 7 : 0;
            if (r === homeRow && c === 4 && !this.inCheck(color)) {
              const enemy = opp(color);
              // Kingside
              if ((color === WHITE ? this.castling.wK : this.castling.bK) &&
                !this.board[homeRow][5] && !this.board[homeRow][6] &&
                this.board[homeRow][7] && this.board[homeRow][7].type === 'r' && this.board[homeRow][7].color === color &&
                !this.isSquareAttacked(homeRow, 5, enemy) && !this.isSquareAttacked(homeRow, 6, enemy)) {
                moves.push({ fromR: homeRow, fromC: 4, toR: homeRow, toC: 6, piece: 'k', color, castle: 'K' });
              }
              // Queenside
              if ((color === WHITE ? this.castling.wQ : this.castling.bQ) &&
                !this.board[homeRow][1] && !this.board[homeRow][2] && !this.board[homeRow][3] &&
                this.board[homeRow][0] && this.board[homeRow][0].type === 'r' && this.board[homeRow][0].color === color &&
                !this.isSquareAttacked(homeRow, 3, enemy) && !this.isSquareAttacked(homeRow, 2, enemy)) {
                moves.push({ fromR: homeRow, fromC: 4, toR: homeRow, toC: 2, piece: 'k', color, castle: 'Q' });
              }
            }
          }
        }
      }
      return moves;
    }

    makeMoveRaw(move) {
      const state = {
        capturedPiece: this.board[move.toR][move.toC],
        enPassantCaptured: null,
        castling: { ...this.castling },
        enPassant: this.enPassant ? { ...this.enPassant } : null,
        halfMove: this.halfMove,
        fullMove: this.fullMove,
        turn: this.turn,
      };

      const piece = this.board[move.fromR][move.fromC];
      this.board[move.fromR][move.fromC] = null;

      if (move.enPassant) {
        const capR = move.fromR;
        state.enPassantCaptured = this.board[capR][move.toC];
        this.board[capR][move.toC] = null;
      }

      if (move.promotion) {
        this.board[move.toR][move.toC] = { type: move.promotion, color: piece.color };
      } else {
        this.board[move.toR][move.toC] = piece;
      }

      if (move.castle === 'K') {
        const row = move.fromR;
        this.board[row][5] = this.board[row][7];
        this.board[row][7] = null;
      } else if (move.castle === 'Q') {
        const row = move.fromR;
        this.board[row][3] = this.board[row][0];
        this.board[row][0] = null;
      }

      // Update castling rights
      if (piece.type === 'k') {
        if (piece.color === WHITE) { this.castling.wK = false; this.castling.wQ = false; }
        else { this.castling.bK = false; this.castling.bQ = false; }
      }
      if (move.fromR === 7 && move.fromC === 0 || move.toR === 7 && move.toC === 0) this.castling.wQ = false;
      if (move.fromR === 7 && move.fromC === 7 || move.toR === 7 && move.toC === 7) this.castling.wK = false;
      if (move.fromR === 0 && move.fromC === 0 || move.toR === 0 && move.toC === 0) this.castling.bQ = false;
      if (move.fromR === 0 && move.fromC === 7 || move.toR === 0 && move.toC === 7) this.castling.bK = false;

      // Update en passant target
      if (move.doublePush) {
        this.enPassant = { r: (move.fromR + move.toR) / 2, c: move.fromC };
      } else {
        this.enPassant = null;
      }

      if (piece.type === 'p' || move.captured) this.halfMove = 0;
      else this.halfMove++;

      if (this.turn === BLACK) this.fullMove++;
      this.turn = opp(this.turn);

      return state;
    }

    unmakeMoveRaw(move, state) {
      this.turn = state.turn;
      this.castling = state.castling;
      this.enPassant = state.enPassant;
      this.halfMove = state.halfMove;
      this.fullMove = state.fullMove;

      const moved = this.board[move.toR][move.toC];
      this.board[move.fromR][move.fromC] = move.promotion
        ? { type: 'p', color: moved.color }
        : moved;
      this.board[move.toR][move.toC] = state.capturedPiece;

      if (move.enPassant) {
        this.board[move.fromR][move.toC] = state.enPassantCaptured;
      }
      if (move.castle === 'K') {
        const row = move.fromR;
        this.board[row][7] = this.board[row][5];
        this.board[row][5] = null;
      } else if (move.castle === 'Q') {
        const row = move.fromR;
        this.board[row][0] = this.board[row][3];
        this.board[row][3] = null;
      }
    }

    getLegalMoves(color = this.turn) {
      const pseudo = this.generatePseudoMoves(color);
      const legal = [];
      for (const m of pseudo) {
        const st = this.makeMoveRaw(m);
        if (!this.inCheck(color)) {
          legal.push(m);
        }
        this.unmakeMoveRaw(m, st);
      }
      return legal;
    }

    getLegalMovesFrom(r, c) {
      const p = this.board[r][c];
      if (!p || p.color !== this.turn) return [];
      return this.getLegalMoves(this.turn).filter((m) => m.fromR === r && m.fromC === c);
    }

    formatSAN(move, allLegalMoves) {
      if (move.castle === 'K') return 'O-O';
      if (move.castle === 'Q') return 'O-O-O';

      let san = '';
      if (move.piece === 'p') {
        if (move.captured) san += FILES[move.fromC] + 'x';
        san += coordToAlg(move.toR, move.toC);
        if (move.promotion) san += '=' + move.promotion.toUpperCase();
      } else {
        san += move.piece.toUpperCase();
        // Disambiguation
        const amb = allLegalMoves.filter(
          (m) =>
            m !== move &&
            m.piece === move.piece &&
            m.toR === move.toR &&
            m.toC === move.toC &&
            !(m.fromR === move.fromR && m.fromC === move.fromC)
        );
        if (amb.length > 0) {
          const sameFile = amb.some((m) => m.fromC === move.fromC);
          const sameRank = amb.some((m) => m.fromR === move.fromR);
          if (!sameFile) san += FILES[move.fromC];
          else if (!sameRank) san += RANKS[move.fromR];
          else san += coordToAlg(move.fromR, move.fromC);
        }
        if (move.captured) san += 'x';
        san += coordToAlg(move.toR, move.toC);
      }
      return san;
    }

    move(fromR, fromC, toR, toC, promotion = 'q') {
      const legal = this.getLegalMoves(this.turn);
      const match = legal.find(
        (m) =>
          m.fromR === fromR &&
          m.fromC === fromC &&
          m.toR === toR &&
          m.toC === toC &&
          (!m.promotion || m.promotion === promotion)
      );
      if (!match) return null;

      let san = this.formatSAN(match, legal);
      const rawState = this.makeMoveRaw(match);

      const oppInCheck = this.inCheck(this.turn);
      const oppLegal = this.getLegalMoves(this.turn);
      if (oppInCheck) {
        san += oppLegal.length === 0 ? '#' : '+';
      }

      const key = this.positionKey();
      this.positionCounts.set(key, (this.positionCounts.get(key) || 0) + 1);

      const record = {
        move: match,
        rawState,
        san,
        posKey: key,
        wasCheck: oppInCheck,
      };
      this.history.push(record);
      return record;
    }

    undo() {
      if (this.history.length === 0) return null;
      const last = this.history.pop();
      const count = this.positionCounts.get(last.posKey) || 0;
      if (count <= 1) this.positionCounts.delete(last.posKey);
      else this.positionCounts.set(last.posKey, count - 1);
      this.unmakeMoveRaw(last.move, last.rawState);
      return last;
    }

    isInsufficientMaterial() {
      const pieces = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (p && p.type !== 'k') pieces.push({ ...p, sqColor: (r + c) % 2 });
        }
      }
      if (pieces.length === 0) return true;
      if (pieces.length === 1 && (pieces[0].type === 'n' || pieces[0].type === 'b')) return true;
      if (
        pieces.length === 2 &&
        pieces[0].type === 'b' &&
        pieces[1].type === 'b' &&
        pieces[0].sqColor === pieces[1].sqColor
      ) {
        return true;
      }
      return false;
    }

    getStatus() {
      const legal = this.getLegalMoves(this.turn);
      const check = this.inCheck(this.turn);

      if (legal.length === 0) {
        if (check) {
          return {
            over: true,
            type: 'checkmate',
            winner: opp(this.turn),
            reason: `Checkmate! ${opp(this.turn) === WHITE ? 'White' : 'Black'} wins`,
          };
        }
        return { over: true, type: 'stalemate', winner: null, reason: 'Draw by stalemate' };
      }

      if (this.halfMove >= 100) {
        return { over: true, type: 'draw', winner: null, reason: 'Draw by 50-move rule' };
      }

      if (this.isInsufficientMaterial()) {
        return { over: true, type: 'draw', winner: null, reason: 'Draw by insufficient material' };
      }

      const key = this.positionKey();
      if ((this.positionCounts.get(key) || 0) >= 3) {
        return { over: true, type: 'draw', winner: null, reason: 'Draw by threefold repetition' };
      }

      return { over: false, inCheck: check, turn: this.turn };
    }

    getCapturedPieces() {
      const white = []; // white captured these black pieces
      const black = []; // black captured these white pieces
      for (const h of this.history) {
        if (h.move.captured) {
          if (h.move.color === WHITE) white.push(h.move.captured);
          else black.push(h.move.captured);
        }
      }
      const order = { q: 5, r: 4, b: 3, n: 2, p: 1 };
      white.sort((a, b) => order[b] - order[a]);
      black.sort((a, b) => order[b] - order[a]);

      const sum = (arr) => arr.reduce((acc, t) => acc + PIECE_VALUES[t] / 100, 0);
      const diff = Math.round((sum(white) - sum(black)) * 10) / 10;
      return { white, black, advantage: diff };
    }

    getPGN(whiteName = 'Player', blackName = 'Icon AI') {
      const date = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
      const status = this.getStatus();
      let result = '*';
      if (status.over) {
        if (status.winner === WHITE) result = '1-0';
        else if (status.winner === BLACK) result = '0-1';
        else result = '1/2-1/2';
      }
      let headers = `[Event "Icon Studios Chess"]\n[Site "Icon Studios"]\n[Date "${date}"]\n[White "${whiteName}"]\n[Black "${blackName}"]\n[Result "${result}"]\n\n`;
      let movesText = '';
      for (let i = 0; i < this.history.length; i++) {
        if (i % 2 === 0) movesText += `${Math.floor(i / 2) + 1}. `;
        movesText += this.history[i].san + ' ';
      }
      return (headers + movesText.trim() + (result !== '*' ? ` ${result}` : '')).trim();
    }

    // ---------- Evaluation & AI ----------
    isEndgame() {
      let queens = 0;
      let minorMajor = 0;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (!p || p.type === 'p' || p.type === 'k') continue;
          if (p.type === 'q') queens++;
          minorMajor++;
        }
      }
      return queens === 0 || minorMajor <= 4;
    }

    evaluate() {
      let score = 0;
      const endgame = this.isEndgame();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (!p) continue;
          const val = PIECE_VALUES[p.type];
          const table = p.type === 'k' && endgame ? PST.k_end : PST[p.type];
          const pstRow = p.color === WHITE ? r : 7 - r;
          const bonus = table[pstRow][c];
          if (p.color === WHITE) score += val + bonus;
          else score -= val + bonus;
        }
      }
      return score;
    }

    scoreMoveForOrdering(m) {
      let s = 0;
      if (m.captured) {
        s += 10 * PIECE_VALUES[m.captured] - PIECE_VALUES[m.piece];
      }
      if (m.promotion) s += PIECE_VALUES[m.promotion];
      if (m.castle) s += 60;
      return s;
    }

    negamax(depth, alpha, beta, colorSign) {
      const legal = this.getLegalMoves(this.turn);
      if (legal.length === 0) {
        if (this.inCheck(this.turn)) return -99999 - depth; // prefer faster mates
        return 0; // stalemate
      }
      if (depth === 0) {
        return colorSign * this.evaluate();
      }

      legal.sort((a, b) => this.scoreMoveForOrdering(b) - this.scoreMoveForOrdering(a));

      let maxEval = -Infinity;
      for (const m of legal) {
        const st = this.makeMoveRaw(m);
        const val = -this.negamax(depth - 1, -beta, -alpha, -colorSign);
        this.unmakeMoveRaw(m, st);
        if (val > maxEval) maxEval = val;
        if (val > alpha) alpha = val;
        if (alpha >= beta) break;
      }
      return maxEval;
    }

    getBestMove(difficulty = 'tactical', opts = {}) {
      const legal = this.getLegalMoves(this.turn);
      if (legal.length === 0) return null;

      let depth = 2;
      let jitter = 0;
      if (difficulty === 'beginner') {
        depth = 1;
        jitter = 260;
      } else if (difficulty === 'casual') {
        depth = 1;
        jitter = 120;
      } else if (difficulty === 'tactical') {
        depth = 2;
        jitter = 30;
      } else if (difficulty === 'master') {
        depth = 3;
        jitter = 0;
      }
      if (typeof opts.depth === 'number') depth = opts.depth;
      if (typeof opts.jitter === 'number') jitter = opts.jitter;

      const colorSign = this.turn === WHITE ? 1 : -1;
      legal.sort((a, b) => this.scoreMoveForOrdering(b) - this.scoreMoveForOrdering(a));

      let bestMove = legal[0];
      let bestScore = -Infinity;
      let alpha = -Infinity;
      const beta = Infinity;

      for (const m of legal) {
        const st = this.makeMoveRaw(m);
        let score = -this.negamax(depth - 1, -beta, -alpha, -colorSign);
        this.unmakeMoveRaw(m, st);
        if (jitter > 0) {
          score += (Math.random() - 0.5) * jitter;
        }
        if (score > bestScore) {
          bestScore = score;
          bestMove = m;
        }
        if (score > alpha) alpha = score;
      }
      return bestMove;
    }
  }

  global.IconChessEngine = ChessEngine;
  global.ICON_CHESS_CONST = { WHITE, BLACK, FILES, RANKS, coordToAlg };
})(window);

};
__run(__scope);
export const IconChessEngine = __scope.IconChessEngine;
export const ICON_CHESS_CONST = __scope.ICON_CHESS_CONST;

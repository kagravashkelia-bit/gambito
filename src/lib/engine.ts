import { Chess } from 'chess.js';
import type { StyleProfile } from './types';

export const PIECE_VALUE: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

const PST_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];
const PST_KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];
const PST_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];
const PST_ROOK = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];
const PST_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];
const PST_KING_MID = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

const PST: Record<string, number[]> = {
  p: PST_PAWN,
  n: PST_KNIGHT,
  b: PST_BISHOP,
  r: PST_ROOK,
  q: PST_QUEEN,
  k: PST_KING_MID,
};

function squareIndex(file: number, rank: number, color: 'w' | 'b'): number {
  // rank 0 = rank 8 in board array; tables are written from white's view
  return color === 'w' ? (7 - rank) * 8 + file : rank * 8 + file;
}

const FILES = 'abcdefgh';

/** Attacks without relying on a specific chess.js minor version. */
export function attacksSquare(game: Chess, target: string, by: 'w' | 'b'): boolean {
  const tf = FILES.indexOf(target[0]);
  const tr = Number(target[1]) - 1;
  const board = game.board();

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f];
      if (!piece || piece.color !== by) continue;
      const df = tf - f;
      const dr = tr - (7 - r);
      const adf = Math.abs(df);
      const adr = Math.abs(dr);
      switch (piece.type) {
        case 'p': {
          const dir = by === 'w' ? 1 : -1;
          if (Math.abs(df) === 1 && dr === dir) return true;
          break;
        }
        case 'n':
          if ((adf === 1 && adr === 2) || (adf === 2 && adr === 1)) return true;
          break;
        case 'k':
          if (adf <= 1 && adr <= 1 && adf + adr > 0) return true;
          break;
        case 'b':
          if (adf === adr && adf > 0 && pathClear(board, f, 7 - r, tf, tr)) return true;
          break;
        case 'r':
          if ((df === 0 || dr === 0) && adf + adr > 0 && pathClear(board, f, 7 - r, tf, tr)) return true;
          break;
        case 'q':
          if ((adf === adr || df === 0 || dr === 0) && adf + adr > 0 && pathClear(board, f, 7 - r, tf, tr)) return true;
          break;
      }
    }
  }
  return false;
}

function pathClear(board: ReturnType<Chess['board']>, f0: number, r0: number, f1: number, r1: number): boolean {
  const df = Math.sign(f1 - f0);
  const dr = Math.sign(r1 - r0);
  let f = f0 + df;
  let r = r0 + dr;
  while (f !== f1 || r !== r1) {
    if (board[r][f]) return false;
    f += df;
    r += dr;
  }
  return true;
}

function kingAttackers(game: Chess, color: 'w' | 'b'): number {
  const king = findKing(game, color === 'w' ? 'b' : 'w');
  if (!king) return 0;
  const tf = FILES.indexOf(king[0]);
  const tr = Number(king[1]) - 1;
  let count = 0;
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      const f = tf + df;
      const r = tr + dr;
      if (f < 0 || f > 7 || r < 0 || r > 7) continue;
      if (attacksSquare(game, `${FILES[f]}${r + 1}`, color)) count += 1;
    }
  }
  return count;
}

function findKing(game: Chess, color: 'w' | 'b'): string | null {
  const board = game.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (p && p.type === 'k' && p.color === color) return `${FILES[f]}${8 - r}`;
    }
  }
  return null;
}

/** Centipawn evaluation from White's point of view. */
export function evaluate(game: Chess): number {
  if (game.isCheckmate()) return game.turn() === 'w' ? -100000 : 100000;
  if (game.isDraw() || game.isStalemate()) return 0;
  let score = 0;
  const board = game.board();
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (!p) continue;
      const sign = p.color === 'w' ? 1 : -1;
      const idx = squareIndex(f, 7 - r, p.color);
      score += sign * (PIECE_VALUE[p.type] + PST[p.type][idx]);
      if (p.type === 'b') p.color === 'w' ? whiteBishops++ : blackBishops++;
    }
  }
  if (whiteBishops >= 2) score += 30;
  if (blackBishops >= 2) score -= 30;
  score += game.moves().length * (game.turn() === 'w' ? 1.5 : -1.5);
  return score;
}

interface SearchCtx {
  nodes: number;
  budget: number;
  botColor: 'w' | 'b';
}

function orderKey(m: { san: string; captured?: string; promotion?: string }): number {
  let s = 0;
  if (m.captured) s += 100 + (PIECE_VALUE[m.captured] ?? 0);
  if (m.promotion) s += 800;
  if (m.san.includes('+')) s += 50;
  return s;
}

function quiescence(game: Chess, alpha: number, beta: number, depth: number, ctx: SearchCtx): number {
  const turn = game.turn();
  let stand = evaluate(game) * (turn === 'w' ? 1 : -1);
  if (depth === 0 || ctx.nodes > ctx.budget) return stand;
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  const moves = game.moves({ verbose: true }).filter((m) => m.captured || m.promotion);
  moves.sort((a, b) => orderKey(b) - orderKey(a));
  for (const m of moves) {
    if (ctx.nodes++ > ctx.budget) break;
    game.move(m.san);
    const score = -quiescence(game, -beta, -alpha, depth - 1, ctx);
    game.undo();
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(game: Chess, depth: number, alpha: number, beta: number, ctx: SearchCtx): number {
  if (depth === 0 || ctx.nodes > ctx.budget) return quiescence(game, alpha, beta, 2, ctx);
  const moves = game.moves({ verbose: true });
  if (!moves.length) {
    if (game.isCheckmate()) return -99000 + depth;
    return 0;
  }
  moves.sort((a, b) => orderKey(b) - orderKey(a));
  let best = -Infinity;
  for (const m of moves) {
    if (ctx.nodes++ > ctx.budget) break;
    game.move(m.san);
    const score = -negamax(game, depth - 1, -beta, -alpha, ctx);
    game.undo();
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best === -Infinity ? quiescence(game, alpha, beta, 2, ctx) : best;
}

export function searchBest(fen: string, depth: number, budget = 20000): { san: string; score: number } | null {
  const game = new Chess(fen);
  if (game.isGameOver()) return null;
  const ctx: SearchCtx = { nodes: 0, budget, botColor: game.turn() as 'w' | 'b' };
  const moves = game.moves({ verbose: true });
  moves.sort((a, b) => orderKey(b) - orderKey(a));
  let best: { san: string; score: number } | null = null;
  let alpha = -Infinity;
  for (const m of moves) {
    game.move(m.san);
    const score = -negamax(game, depth - 1, -Infinity, -alpha, ctx);
    game.undo();
    if (!best || score > best.score) best = { san: m.san, score };
    if (score > alpha) alpha = score;
    if (ctx.nodes > ctx.budget) break;
  }
  return best;
}

export interface BotMove {
  san: string;
  from: string;
  to: string;
  promotion?: string;
  comment: string;
  fromBook: boolean;
  quality: 'fiel' | 'error';
}

function pickWeighted(entries: Array<{ san: string; weight: number }>): string {
  const total = entries.reduce((s, e) => s + e.weight, 0);
  let r = Math.random() * total;
  for (const e of entries) {
    r -= e.weight;
    if (r <= 0) return e.san;
  }
  return entries[entries.length - 1].san;
}

function styleParams(profile: StyleProfile) {
  const s = profile.scores;
  return {
    aggression: s.aggression / 100,
    tactics: s.tactics / 100,
    opening: s.opening / 100,
    endgame: s.endgame / 100,
    risk: s.risk / 100,
    solidity: s.solidity / 100,
  };
}

function materialDiff(game: Chess, color: 'w' | 'b'): number {
  let diff = 0;
  for (const row of game.board()) {
    for (const p of row) {
      if (!p) continue;
      const v = PIECE_VALUE[p.type] / 100;
      diff += p.color === color ? v : -v;
    }
  }
  return diff;
}

function styleBonus(game: Chess, move: { san: string; from: string; to: string; piece: string; captured?: string; flags: string }, profile: StyleProfile): number {
  const p = styleParams(profile);
  const ply = game.history().length;
  const botColor = game.turn() === 'w' ? 'b' : 'w';
  let bonus = 0;

  if (move.captured) bonus += 34 * p.aggression + 22 * p.tactics;
  if (game.isCheck()) bonus += 30 * p.aggression + 26 * p.tactics;
  if (move.flags.includes('k') || move.flags.includes('q')) bonus += 45 * p.solidity;
  if (move.piece === 'q' && ply < 16) bonus += 55 * p.risk;
  if ((move.piece === 'n' || move.piece === 'b') && ply < 24) bonus += 16 * p.opening;
  if (move.piece === 'k' && !move.flags.includes('k') && !move.flags.includes('q') && ply < 50) bonus -= 30 * p.solidity;
  if (move.piece === 'p') {
    const toRank = Number(move.to[1]);
    const advancing = botColor === 'w' ? toRank : 9 - toRank;
    if (advancing >= 5) bonus += 18 * p.aggression + 8 * p.risk;
  }
  const enemyKing = findKing(game, botColor === 'w' ? 'b' : 'w');
  if (enemyKing && ply < 60) {
    const kf = FILES.indexOf(enemyKing[0]);
    const kr = Number(enemyKing[1]) - 1;
    const tf = FILES.indexOf(move.to[0]);
    const tr = Number(move.to[1]) - 1;
    if (Math.abs(tf - kf) <= 2 && Math.abs(tr - kr) <= 2) bonus += 22 * p.aggression;
  }
  if (materialDiff(game, botColor) >= 2 && (move.captured || ply > 50)) {
    bonus += 20 * p.endgame + 10 * p.solidity;
  }
  const whiteKing = findKing(game, 'w');
  const blackKing = findKing(game, 'b');
  if (whiteKing && blackKing) {
    const botSide = botColor === 'w' ? 'w' : 'b';
    if (botColor === 'w') bonus += kingAttackers(game, botSide) * 1.2 * p.aggression;
  }
  return bonus;
}

function describe(move: { san: string; captured?: string; flags: string; piece: string }, profile: StyleProfile, book: boolean): string {
  if (book) return 'Sale de tu propio repertorio: esta jugada la has hecho tú en partidas reales.';
  const p = styleParams(profile);
  if (move.san.includes('#') || move.san.includes('+')) return 'Tu clon busca el jaque: es lo primero que mira en el tablero.';
  if (move.captured && p.aggression > 0.6) return `Cambia material sin dudar — captura con ${move.san}. Coherente con su estilo agresivo.`;
  if (move.captured) return 'Simplifica el material: tu clon prioriza posiciones limpias.';
  if (move.flags.includes('k') || move.flags.includes('q')) return 'Pone al rey a salvo antes de arriesgar. Puro instinto de solidez.';
  if (move.piece === 'q' && p.risk > 0.5) return 'Activa la dama pronto: le puede la impaciencia.';
  if (move.piece === 'p') return 'Gana espacio con el peón, como en tus partidas.';
  return 'Jugada de desarrollo tranquila, fiel a tu repertorio.';
}

export function chooseBotMove(profile: StyleProfile, fen: string, historySan: string[]): BotMove | null {
  const game = new Chess(fen);
  if (game.isGameOver()) return null;
  const legal = game.moves({ verbose: true });

  // 1) Opening book: their own moves from positions they have played.
  if (historySan.length <= 10) {
    const key = historySan.join(' ');
    if (key) {
      const lines = profile.book.filter((b) => b.line === key);
      if (lines.length) {
        const valid = lines.filter((l) => legal.some((m) => m.san === l.next));
        if (valid.length) {
          const san = pickWeighted(valid.map((l) => ({ san: l.next, weight: l.count })));
          const m = legal.find((x) => x.san === san)!;
          return {
            san: m.san,
            from: m.from,
            to: m.to,
            promotion: m.promotion,
            comment: describe(m, profile, true),
            fromBook: true,
            quality: 'fiel',
          };
        }
      }
    }
  }

  // 2) Search with their strength.
  const depth = profile.rating >= 1800 ? 3 : profile.rating >= 1200 ? 2 : 1;
  const budget = profile.rating >= 1800 ? 14000 : 7000;
  const ctx: SearchCtx = { nodes: 0, budget, botColor: game.turn() as 'w' | 'b' };
  const ordered = [...legal].sort((a, b) => orderKey(b) - orderKey(a));
  const scored: Array<{ move: (typeof legal)[number]; score: number; total: number }> = [];

  for (const m of ordered) {
    game.move(m.san);
    const raw = -negamax(game, depth - 1, -Infinity, Infinity, ctx);
    const bonus = styleBonus(game, m, profile);
    game.undo();
    scored.push({ move: m, score: raw, total: raw + bonus + (Math.random() - 0.5) * 26 });
    if (ctx.nodes > budget) break;
  }
  if (!scored.length) return null;

  // 3) Blunder frequency calibrated from their real games.
  const userMovesPerGame = Math.max(12, profile.avgGameLength / 2);
  const blunderChance = Math.min(0.16, Math.max(0.006, (profile.blunderPerGame / userMovesPerGame) * 0.95));
  if (Math.random() < blunderChance) {
    // A believable error: a poor-looking move, not a random giveaway.
    const sorted = [...scored].sort((a, b) => a.score - b.score);
    const pool = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.25)));
    const pick = pool[Math.floor(Math.random() * pool.length)].move;
    return {
      san: pick.san,
      from: pick.from,
      to: pick.to,
      promotion: pick.promotion,
      comment: 'Error de cálculo: así se le escapan partidas en tu rango. Tu clon tiene las mismas fugas.',
      fromBook: false,
      quality: 'error',
    };
  }

  scored.sort((a, b) => b.total - a.total);
  const best = scored[0];
  return {
    san: best.move.san,
    from: best.move.from,
    to: best.move.to,
    promotion: best.move.promotion,
    comment: describe(best.move, profile, false),
    fromBook: false,
    quality: 'fiel',
  };
}

export function botDepthFor(rating: number): number {
  return rating >= 1800 ? 3 : rating >= 1200 ? 2 : 1;
}

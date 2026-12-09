import { Chess } from 'chess.js';
import type { Move } from 'chess.js';
import type {
  GameSummary,
  OpeningsEntry,
  Platform,
  StyleProfile,
  StyleScores,
} from './types';

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

/**
 * Static "is something hanging?" probe: the maximum material the side to move
 * can win on a single capture considering one recapture. Cheap, approximate,
 * and good enough to measure blunder rate across thousands of moves.
 */
function hangingGain(game: Chess): number {
  const moves = game.moves({ verbose: true });
  let best = 0;
  for (const m of moves) {
    if (!m.captured) continue;
    let gain = VALUE[m.captured] ?? 0;
    try {
      game.move(m.san);
    } catch {
      continue;
    }
    const replies = game.moves({ verbose: true }).filter((r) => r.to === m.to);
    if (replies.length) {
      let minRecapture = 99;
      for (const r of replies) {
        minRecapture = Math.min(minRecapture, r.captured ? VALUE[r.captured] ?? 0 : 0);
      }
      if (minRecapture < (VALUE[m.piece] ?? 0)) gain -= minRecapture;
      else gain = 0;
    }
    game.undo();
    if (gain > best) best = gain;
  }
  return best;
}

const OPENING_NAMES: Array<{ prefix: string; name: string }> = [
  { prefix: 'e4 c5', name: 'Siciliana' },
  { prefix: 'e4 e5 Nf3 Nc6 Bb5', name: 'Apertura Española' },
  { prefix: 'e4 e5 Nf3 Nc6 Bc4', name: 'Italiana' },
  { prefix: 'e4 e5 Nf3 Nc6 d4', name: 'Escocesa' },
  { prefix: 'e4 e5 Nf3 Nf6', name: 'Petrov' },
  { prefix: 'e4 e5 f4', name: 'Gambito de rey' },
  { prefix: 'e4 e5 Nf3 d6', name: 'Defensa Philidor' },
  { prefix: 'e4 e5 Nf3 Nc6 Nc3', name: 'Cuatro caballos' },
  { prefix: 'e4 e5', name: 'Apertura abierta' },
  { prefix: 'e4 e6', name: 'Francesa' },
  { prefix: 'e4 c6', name: 'Caro-Kann' },
  { prefix: 'e4 d5', name: 'Escandinava' },
  { prefix: 'e4 d6', name: 'Pirc' },
  { prefix: 'e4 g6', name: 'Moderna' },
  { prefix: 'e4 Nf6', name: 'Alekhine' },
  { prefix: 'd4 d5 c4 e6', name: 'Gambito de dama rechazado' },
  { prefix: 'd4 d5 c4 c6', name: 'Eslava' },
  { prefix: 'd4 d5 c4 dxc4', name: 'Gambito de dama aceptado' },
  { prefix: 'd4 d5 c4', name: 'Gambito de dama' },
  { prefix: 'd4 d5 Bf4', name: 'Sistema Londres' },
  { prefix: 'd4 Nf6 c4 g6', name: 'India de rey' },
  { prefix: 'd4 Nf6 c4 e6', name: 'India de dama / Nimzo' },
  { prefix: 'd4 Nf6 c4 c5', name: 'Benoni' },
  { prefix: 'd4 Nf6 Bf4', name: 'Londres vs India' },
  { prefix: 'd4 f5', name: 'Holandesa' },
  { prefix: 'd4 d5', name: 'Peón de dama' },
  { prefix: 'c4', name: 'Inglesa' },
  { prefix: 'Nf3', name: 'Réti' },
  { prefix: 'g3', name: 'Sistema catalán / húngara' },
  { prefix: 'e4', name: 'Peón de rey' },
  { prefix: 'd4', name: 'Peón de dama' },
];

function openingName(moves: string[]): string {
  const line = moves.join(' ');
  let best = '';
  let bestLen = 0;
  for (const o of OPENING_NAMES) {
    if (line.startsWith(o.prefix) && o.prefix.length > bestLen) {
      best = o.name;
      bestLen = o.prefix.length;
    }
  }
  return best || 'Apertura irregular';
}

function colorAccent(platform: Platform): string {
  return platform === 'lichess' ? 'Lichess' : 'Chess.com';
}

export function analyzeGames(
  platform: Platform,
  username: string,
  displayName: string,
  ratings: Record<string, number>,
  games: GameSummary[],
): StyleProfile {
  if (!games.length) throw new Error('No encontré partidas jugadas suficientes para analizar tu estilo.');

  let userMoves = 0;
  let captures = 0;
  let checks = 0;
  let pawnStorms = 0;
  let blunders = 0;
  let castled = 0;
  let queenMoveSum = 0;
  let queenMoves = 0;
  let earlyQueenGames = 0;
  let totalPlies = 0;
  let longGames = 0;
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let knightFirst = 0;
  let bishopFirst = 0;
  let ratingSum = 0;
  let ratingCount = 0;

  const openingMap = new Map<string, OpeningsEntry>();
  const bookMap = new Map<string, { next: string; count: number }>();

  for (const g of games) {
    const chess = new Chess();
    let history: Move[] = [];
    try {
      chess.loadPgn(g.pgn);
      history = chess.history({ verbose: true });
    } catch {
      continue;
    }
    if (!history.length) continue;
    if (g.result === 'win') wins += 1;
    else if (g.result === 'draw') draws += 1;
    else losses += 1;
    if (g.userRating) {
      ratingSum += g.userRating;
      ratingCount += 1;
    }
    totalPlies += history.length;
    if (history.length >= 60) longGames += 1;

    // board replay for hanging-piece detection
    const replay = new Chess();
    const sanLine: string[] = [];
    let didCastle = false;
    let firstMinor: 'n' | 'b' | null = null;
    let earlyQueenThisGame = false;
    let queenMovesThisGame = 0;
    let gameOpeningKey: string | null = null;

    history.forEach((m, ply) => {
      try {
        replay.move(m.san, { strict: false });
      } catch {
        return;
      }
      const isUser = m.color === g.color;
      sanLine.push(m.san);

      if (isUser) {
        userMoves += 1;
        if (m.captured) captures += 1;
        if (replay.isCheck()) checks += 1;
        if (m.piece === 'p') {
          const toRank = Number(m.to[1]);
          if ((g.color === 'w' && toRank >= 6) || (g.color === 'b' && toRank <= 3)) pawnStorms += 1;
        }
        if ((m.flags.includes('k') || m.flags.includes('q')) && !didCastle) didCastle = true;
        if (m.piece === 'q') {
          queenMoves += 1;
          queenMovesThisGame += 1;
          queenMoveSum += Math.floor(ply / 2) + 1;
        }
        if ((m.piece === 'n' || m.piece === 'b') && !firstMinor) firstMinor = m.piece;
        if (m.piece === 'q' && ply <= 16) earlyQueenThisGame = true;

        // attacking side to move now: what can the opponent win immediately?
        const gain = hangingGain(replay);
        if (gain >= 3) blunders += 1;
      }

      // Opening book: whenever the user is to move (early), remember what
      // they actually played from this exact position.
      if (isUser && sanLine.length <= 10) {
        const key = sanLine.slice(0, -1).join(' ');
        const prev = bookMap.get(key);
        bookMap.set(key, { next: m.san, count: (prev?.count ?? 0) + 1 });
      }

      // Opening repertoire entries from the user's first 8 plies.
      if (sanLine.length <= 8 && isUser) {
        const key = sanLine.join(' ');
        gameOpeningKey = key;
        const entry = openingMap.get(key);
        if (entry) entry.count += 1;
        else
          openingMap.set(key, {
            name: openingName(sanLine),
            san: key,
            count: 1,
            wins: 0,
            draws: 0,
            losses: 0,
            color: g.color,
          });
      }
    });

    if (didCastle) castled += 1;
    if (earlyQueenThisGame && queenMovesThisGame >= 2) earlyQueenGames += 1;
    if (firstMinor === 'n') knightFirst += 1;
    if (firstMinor === 'b') bishopFirst += 1;

    const deepest = gameOpeningKey ? openingMap.get(gameOpeningKey) : undefined;
    if (deepest) {
      if (g.result === 'win') deepest.wins += 1;
      else if (g.result === 'draw') deepest.draws += 1;
      else deepest.losses += 1;
    }
  }

  const gamesN = Math.max(1, games.length);
  const movesN = Math.max(1, userMoves);
  const captureRate = captures / movesN;
  const checkRate = checks / movesN;
  const stormRate = pawnStorms / movesN;
  const blunderRate = blunders / movesN;
  const castlingRate = castled / gamesN;
  const avgGameLength = totalPlies / gamesN;
  const endgameRate = longGames / gamesN;
  const earlyQueenRate = earlyQueenGames / gamesN;
  const knightFirstRate = knightFirst / Math.max(1, knightFirst + bishopFirst);
  const avgQueenMove = queenMoves ? queenMoveSum / queenMoves : 12;
  const blunderPerGame = blunders / gamesN;

  const rating =
    ratings.rapid ?? ratings.blitz ?? ratings.classical ?? ratings.bullet ??
      (ratingCount ? Math.round(ratingSum / ratingCount) : 1200);

  // Scores are calibrated so an average club player sits near 50.
  const aggression = clamp(20 + captureRate * 190 + checkRate * 260 + stormRate * 420 + earlyQueenRate * 18);
  const tactics = clamp(96 - blunderRate * 620 + checkRate * 90 + Math.min(captureRate, 0.2) * 60);
  const solidity = clamp(45 - blunderRate * 520 + castlingRate * 48 - earlyQueenRate * 14);
  const opening = clamp(24 + castlingRate * 40 + Math.min(gamesN, 30) * 0.7 + (1 - openingMap.size / Math.max(1, gamesN)) * 22);
  const endgame = clamp(28 + endgameRate * 70 + (1 - blunderRate * 9) * 10);
  const risk = clamp(12 + earlyQueenRate * 55 + stormRate * 300 + (knightFirstRate > 0.7 ? 14 : 0));

  const scores: StyleScores = {
    aggression: Math.round(aggression),
    tactics: Math.round(tactics),
    opening: Math.round(opening),
    endgame: Math.round(endgame),
    risk: Math.round(risk),
    solidity: Math.round(solidity),
  };

  const labels: string[] = [];
  if (scores.aggression >= 60) labels.push('Atacante de rey');
  if (scores.tactics >= 62) labels.push('Táctico');
  if (scores.solidity >= 62) labels.push('Sólido posicional');
  if (scores.endgame >= 62) labels.push('Especialista en finales');
  if (scores.risk >= 60) labels.push('Iniciativa y riesgo');
  if (scores.opening >= 62) labels.push('Repertorio consistente');
  if (!labels.length) labels.push('Jugador de equilibrio');

  const quirks: string[] = [];
  if (castlingRate < 0.55) quirks.push('Enroca tarde o se queda con el rey en el centro.');
  else if (castlingRate > 0.9) quirks.push('Casi siempre pone su rey a salvo: prioriza el enroque.');
  if (earlyQueenRate > 0.35) quirks.push(`Saca la dama antes de la jugada 8 en el ${Math.round(earlyQueenRate * 100)}% de sus partidas.`);
  if (knightFirstRate > 0.65) quirks.push('Desarrolla caballos antes que alfiles: le gusta el juego cerrado.');
  if (knightFirstRate < 0.35) quirks.push('Prefiere sacar alfiles primero: busca diagonales largas.');
  if (checkRate > 0.075) quirks.push('Busca jaques de forma instintiva, incluso sin ganancia clara.');
  if (stormRate > 0.055) quirks.push('Empuja peones hacia el rey rival: ataque directo, no preparación.');
  if (blunderRate > 0.075) quirks.push('Pierde material por piezas colgadas con frecuencia: su punto débil es el cálculo corto.');
  if (endgameRate > 0.55) quirks.push('Sus partidas suelen llegar al final: no le asusta la técnica.');
  if (draws / gamesN < 0.08) quirks.push('Casi nunca hace tablas: juega a ganar o perder, sin medias tintas.');
  if (quirks.length < 3) quirks.push('Mantiene un repertorio estable y repite las mismas ideas.');

  const openings = [...openingMap.values()]
    .filter((o) => o.san.split(' ').length >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const book = [...bookMap.entries()]
    .map(([line, v]) => ({ line, next: v.next, count: v.count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 220);

  const summary = buildSummary(labels, scores, blunderPerGame, rating);

  return {
    username,
    displayName: displayName || username,
    platform,
    gamesAnalyzed: gamesN,
    ratings,
    rating,
    scores,
    labels,
    summary,
    quirks: quirks.slice(0, 4),
    blunderPerGame: Math.round(blunderPerGame * 10) / 10,
    accuracyApprox: Math.round(clamp(96 - blunderRate * 430, 35, 96)),
    avgGameLength: Math.round(avgGameLength),
    castlingRate: Math.round(castlingRate * 100),
    checkRate: Math.round(checkRate * 1000) / 10,
    captureRate: Math.round(captureRate * 1000) / 10,
    avgQueenMove: Math.round(avgQueenMove * 10) / 10,
    openings,
    book,
    wins,
    draws,
    losses,
    createdAt: Date.now(),
    source: 'live',
  };
}

function buildSummary(labels: string[], s: StyleScores, blunderPerGame: number, rating: number): string {
  const style = labels[0].toLowerCase();
  const strength =
    s.tactics >= 65 ? 'su cálculo y sus golpes tácticos' :
    s.solidity >= 65 ? 'su solidez y su paciencia' :
    s.aggression >= 60 ? 'su iniciativa constante' : 'su juego equilibrado';
  const weakness =
    blunderPerGame >= 2.2 ? 'las piezas colgadas y el cálculo de dos jugadas' :
    s.endgame < 50 ? 'los finales: llega igualado y se le escapan' :
    s.opening < 55 ? 'la apertura: cambia de repertorio y sale sin plan' :
    'la conversión de ventajas pequeñas';
  return `En tu rango (~${Math.round(rating)} Elo) tu juego se apoya en ${strength}, con rasgos de ${style}. Tu mayor fuga de puntos está en ${weakness}.`;
}

export function platformLabel(p: Platform): string {
  return colorAccent(p);
}

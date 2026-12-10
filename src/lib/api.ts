import { Chess } from 'chess.js';
import type { Color, GameSummary, Platform } from './types';

/**
 * Public, CORS-enabled endpoints. No API key needed.
 */
const LICHESS_HOST = 'https://lichess.org';
const CHESSCOM_HOST = 'https://api.chess.com/pub';

function parseResultForUser(result: string | undefined, color: Color): 'win' | 'draw' | 'loss' {
  if (!result) return 'draw';
  if (result === '1/2-1/2') return 'draw';
  const whiteWon = result === '1-0';
  return (whiteWon && color === 'w') || (!whiteWon && color === 'b') ? 'win' : 'loss';
}

function header(pgn: string, key: string): string | undefined {
  const m = pgn.match(new RegExp(`\\[${key} "([^"]*)"\\]`));
  return m?.[1];
}

const MAX_GAMES_BYTES = 8 * 1024 * 1024;
const MAX_PGN_CHARS = 500000;
function truncatePgn(pgn: string): string {
  if (pgn.length <= MAX_PGN_CHARS) return pgn;
  const cut = pgn.lastIndexOf('\n', MAX_PGN_CHARS);
  let body = pgn.slice(0, cut > 0 ? cut : MAX_PGN_CHARS);
  if (!body.includes('[Result "*"]') && !body.includes('[Result "1-0"]') && !body.includes('[Result "0-1"]')) body += '\n[Result "*"]';
  return body;
}
function safeArchiveUrl(u: string): string | null {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && url.hostname === 'api.chess.com' ? url.href : null;
  } catch {
    return null;
  }
}
/* Quita las cabeceras PGN [Clase "…"] con un barrido lineal, sin regex:
   la expresión anterior con backtracking era vulnerable a ReDoS ante
   entradas hostiles (S2486). */
function stripMeta(pgn: string): string {
  let out = '';
  let i = 0;
  while (i < pgn.length) {
    if (pgn[i] === '[') {
      const close = pgn.indexOf(']', i);
      if (close === -1) break; // resto es juego (o basura) tras un '[' sin cierre
      i = close + 1;
      while (i < pgn.length && /\s/.test(pgn[i])) i++;
    } else {
      out += pgn[i];
      i++;
    }
  }
  return out.trim();
}

const FETCH_TIMEOUT_MS = 20000;
export async function fetchWithTimeout(url: string, ms = FETCH_TIMEOUT_MS): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw new Error('La conexión ha tardado demasiado (timeout).');
    throw err;
  } finally {
    clearTimeout(t);
  }
}
function isChessComArchive(url: string): boolean {
  return !!safeArchiveUrl(url);
}

async function fetchLichess(username: string): Promise<{ games: GameSummary[]; ratings: Record<string, number> }> {
  const user = username.trim().toLowerCase();
  if (!user) throw new Error('Escribe un usuario de Lichess.');
  const res = await fetchWithTimeout(`${LICHESS_HOST}/api/user/${encodeURIComponent(user)}`);
  if (res.status === 404) throw new Error(`No existe el usuario "${username}" en Lichess.`);
  if (!res.ok) throw new Error('Lichess no respondió. Inténtalo de nuevo en unos segundos.');
  const profile = await res.json();
  const ratings: Record<string, number> = {};
  for (const key of ['bullet', 'blitz', 'rapid', 'classical']) {
    const r = profile?.perfs?.[key]?.rating;
    if (typeof r === 'number') ratings[key] = r;
  }

  const gamesRes = await fetchWithTimeout(
    `${LICHESS_HOST}/api/games/user/${encodeURIComponent(user)}?max=45&rated=true&perfType=blitz,rapid,classical&clocks=false&evals=false&opening=false`, 30000,
  );
  if (!gamesRes.ok) throw new Error('No se pudieron descargar tus partidas de Lichess.');
  let text = await gamesRes.text();
  if (text.length > MAX_GAMES_BYTES) text = text.slice(0, MAX_GAMES_BYTES);
  const rawGames = text.split(/\r?\n\r?\n(?=\[Event )/).filter(Boolean);
  const games: GameSummary[] = [];
  for (const raw of rawGames) {
    const color = (header(raw, 'Orientation') ?? (header(raw, 'White')?.toLowerCase() === user ? 'w' : 'b')) as Color;
    const isWhite = color === 'w';
    const userElo = header(raw, isWhite ? 'WhiteElo' : 'BlackElo');
    const oppElo = header(raw, isWhite ? 'BlackElo' : 'WhiteElo');
    const game = new Chess();
    try {
      game.loadPgn(stripMeta(truncatePgn(raw)));
    } catch {
      continue;
    }
    if (game.history().length < 6) continue;
    games.push({
      id: header(raw, 'LichessID') ?? `${games.length}`,
      url: header(raw, 'Site') ?? '', // nunca se pinta como href sin validar (safeHttpUrl en la vista)
      pgn: stripMeta(raw),
      color,
      opponent: header(raw, isWhite ? 'Black' : 'White') ?? 'Rival',
      opponentRating: oppElo ? Number(oppElo) : undefined,
      userRating: userElo ? Number(userElo) : undefined,
      result: parseResultForUser(header(raw, 'Result'), color),
      timeControl: header(raw, 'TimeControl'),
      date: Number(header(raw, 'UTCDate')?.replace(/\./g, '') ?? 0) || undefined,
    });
  }
  return { games, ratings };
}

async function fetchChessCom(username: string): Promise<{ games: GameSummary[]; ratings: Record<string, number> }> {
  const user = username.trim().toLowerCase();
  if (!user) throw new Error('Escribe un usuario de Chess.com.');
  const profileRes = await fetchWithTimeout(`${CHESSCOM_HOST}/player/${encodeURIComponent(user)}`);
  if (profileRes.status === 404) throw new Error(`No existe el usuario "${username}" en Chess.com.`);
  if (!profileRes.ok) throw new Error('Chess.com no respondió. Inténtalo de nuevo en unos segundos.');
  const profile = await profileRes.json();
  const ratings: Record<string, number> = {};
  if (profile?.ratings?.rapid) ratings.rapid = profile.ratings.rapid;
  if (profile?.ratings?.blitz) ratings.blitz = profile.ratings.blitz;
  if (profile?.ratings?.bullet) ratings.bullet = profile.ratings.bullet;
  if (profile?.ratings?.daily && !ratings.rapid) ratings.classical = profile.ratings.daily;
  const nationalId = profile?.player_id;

  const archivesRes = await fetchWithTimeout(`${CHESSCOM_HOST}/player/${encodeURIComponent(user)}/games/archives`);
  if (!archivesRes.ok) throw new Error('No se pudieron listar tus partidas de Chess.com.');
  const archives: string[] = (await archivesRes.json())?.archives ?? [];
  const latest = archives.slice(-3).reverse();
  const games: GameSummary[] = [];

  for (const url of latest) {
    if (games.length >= 45) break;
    try {
      if (!isChessComArchive(url)) continue;
      const monthRes = await fetchWithTimeout(url);
      if (!monthRes.ok) continue;
      const month = await monthRes.json();
      const list: any[] = (month?.games ?? []).reverse();
      for (const g of list) {
        if (games.length >= 45) break;
        if (!g?.pgn) continue;
        if (g.rules && g.rules !== 'chess') continue;
        const isWhite = g?.white?.username?.toLowerCase() === user || g?.white?.username?.toLowerCase() === nationalId;
        const color: Color = isWhite ? 'w' : 'b';
        if (g?.white?.username?.toLowerCase() !== user && g?.black?.username?.toLowerCase() !== user) continue;
        const result: 'win' | 'draw' | 'loss' =
          g?.white?.result === 'win' ? (color === 'w' ? 'win' : 'loss')
          : g?.black?.result === 'win' ? (color === 'b' ? 'win' : 'loss')
          : 'draw';
        const chess = new Chess();
        try {
          chess.loadPgn(stripMeta(truncatePgn(g.pgn)));
        } catch {
          continue;
        }
        if (chess.history().length < 6) continue;
        games.push({
          id: g.uuid ?? g.url ?? `${games.length}`,
          url: g.url ?? '',
          pgn: stripMeta(g.pgn),
          color,
          opponent: isWhite ? g?.black?.username ?? 'Rival' : g?.white?.username ?? 'Rival',
          opponentRating: isWhite ? g?.black?.rating : g?.white?.rating,
          userRating: isWhite ? g?.white?.rating : g?.black?.rating,
          result,
          timeControl: g?.time_class,
          date: g?.end_time,
        });
      }
    } catch {
      // skip unreadable archive
    }
  }
  return { games, ratings };
}

export async function fetchGames(platform: Platform, username: string) {
  return platform === 'lichess' ? fetchLichess(username) : fetchChessCom(username);
}

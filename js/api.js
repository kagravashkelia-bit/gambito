/* Acceso a las APIs públicas de Lichess y Chess.com (sin claves), en JS puro.
   Misma lógica que api.ts. */
(function (global) {
  'use strict';

  var LICHESS_HOST = 'https://lichess.org';
  var CHESSCOM_HOST = 'https://api.chess.com/pub';
  /* Límite de seguridad: un PGN hostil o corrupto no debe poder inundar
     la memoria ni bloquear el motor. */
  var MAX_GAMES_BYTES = 8 * 1024 * 1024;
  var MAX_PGN_CHARS = 500000;
  function truncatePgn(pgn) {
    pgn = String(pgn || '');
    if (pgn.length > MAX_PGN_CHARS) {
      var cut = pgn.lastIndexOf('\n', MAX_PGN_CHARS);
      var body = pgn.slice(0, cut > 0 ? cut : MAX_PGN_CHARS);
      if (body.indexOf('[Result "*"]') < 0 && body.indexOf('[Result "1-0"]') < 0 && body.indexOf('[Result "0-1"]') < 0) {
        body += '\n[Result "*"]';
      }
      return body;
    }
    return pgn;
  }
  function safeArchiveUrl(u) {
    try {
      var url = new URL(String(u || ''));
      return (url.protocol === 'https:' && url.hostname === 'api.chess.com') ? url.href : null;
    } catch (e) { return null; }
  }
  var ChessCtor = global.Chess;

  function parseResultForUser(result, color) {
    if (!result) return 'draw';
    if (result === '1/2-1/2') return 'draw';
    var whiteWon = result === '1-0';
    return (whiteWon && color === 'w') || (!whiteWon && color === 'b') ? 'win' : 'loss';
  }

  var FETCH_TIMEOUT_MS = 20000;
  function fetchWithTimeout(url, ms) {
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, ms || FETCH_TIMEOUT_MS);
    return fetch(url, { signal: ctrl.signal }).then(function (r) {
      clearTimeout(t);
      return r;
    }, function (err) {
      clearTimeout(t);
      if (err && err.name === 'AbortError') throw new Error('La conexión ha tardado demasiado (timeout).');
      throw err;
    });
  }
  function isChessComArchive(url) { return !!safeArchiveUrl(url); }

  function header(pgn, key) {
    var m = pgn.match(new RegExp('\\[' + key + ' "([^"]*)"\\]'));
    return m ? m[1] : undefined;
  }

  /* Barrido lineal sin regex (la expresión con backtracking era la
     señalada por S2486: riesgo ReDoS ante PGN hostil). */
  function stripMeta(pgn) {
    var out = '';
    var i = 0;
    while (i < pgn.length) {
      if (pgn[i] === '[') {
        var close = pgn.indexOf(']', i);
        if (close === -1) { out += pgn.slice(i); break; }
        i = close + 1;
        while (i < pgn.length && /\s/.test(pgn[i])) i++;
      } else {
        out += pgn[i];
        i++;
      }
    }
    return out.trim();
  }

  async function fetchLichess(username) {
    var user = username.trim().toLowerCase();
    if (!user) throw new Error('Escribe un usuario de Lichess.');
    var res = await fetchWithTimeout(LICHESS_HOST + '/api/user/' + encodeURIComponent(user));
    if (res.status === 404) throw new Error('No existe el usuario "' + username + '" en Lichess.');
    if (!res.ok) throw new Error('Lichess no respondió. Inténtalo de nuevo en unos segundos.');
    var profile = await res.json();
    var ratings = {};
    ['bullet', 'blitz', 'rapid', 'classical'].forEach(function (key) {
      var r = profile && profile.perfs && profile.perfs[key] && profile.perfs[key].rating;
      if (typeof r === 'number') ratings[key] = r;
    });

    var gamesRes = await fetchWithTimeout(
      LICHESS_HOST + '/api/games/user/' + encodeURIComponent(user) +
      '?max=45&rated=true&perfType=blitz,rapid,classical&clocks=false&evals=true&opening=false', 30000
    );
    if (!gamesRes.ok) throw new Error('No se pudieron descargar tus partidas de Lichess.');
    var text = await gamesRes.text();
    if (text.length > MAX_GAMES_BYTES) text = text.slice(0, MAX_GAMES_BYTES);
    var rawGames = text.split(/\r?\n\r?\n(?=\[Event )/).filter(Boolean);
    var games = [];
    rawGames.forEach(function (raw) {
      var color = header(raw, 'Orientation') ||
        (header(raw, 'White') && header(raw, 'White').toLowerCase() === user ? 'w' : 'b');
      var isWhite = color === 'w';
      var userElo = header(raw, isWhite ? 'WhiteElo' : 'BlackElo');
      var oppElo = header(raw, isWhite ? 'BlackElo' : 'WhiteElo');
      var game = new ChessCtor();
      try { game.loadPgn(stripMeta(truncatePgn(raw))); } catch (e) { return; }
      if (game.history().length < 6) return;
      games.push({
        id: header(raw, 'LichessID') || String(games.length),
        url: header(raw, 'Site') || '',
        pgn: stripMeta(truncatePgn(raw)),
        color: color,
        opponent: header(raw, isWhite ? 'Black' : 'White') || 'Rival',
        opponentRating: oppElo ? Number(oppElo) : undefined,
        userRating: userElo ? Number(userElo) : undefined,
        result: parseResultForUser(header(raw, 'Result'), color),
        timeControl: header(raw, 'TimeControl'),
        date: Number((header(raw, 'UTCDate') || '').replace(/\./g, '')) || undefined
      });
    });
    return { games: games, ratings: ratings };
  }

  async function fetchChessCom(username) {
    var user = username.trim().toLowerCase();
    if (!user) throw new Error('Escribe un usuario de Chess.com.');
    var profileRes = await fetchWithTimeout(CHESSCOM_HOST + '/player/' + encodeURIComponent(user));
    if (profileRes.status === 404) throw new Error('No existe el usuario "' + username + '" en Chess.com.');
    if (!profileRes.ok) throw new Error('Chess.com no respondió. Inténtalo de nuevo en unos segundos.');
    var profile = await profileRes.json();
    var ratings = {};
    if (profile && profile.ratings && profile.ratings.rapid) ratings.rapid = profile.ratings.rapid;
    if (profile && profile.ratings && profile.ratings.blitz) ratings.blitz = profile.ratings.blitz;
    if (profile && profile.ratings && profile.ratings.bullet) ratings.bullet = profile.ratings.bullet;
    if (profile && profile.ratings && profile.ratings.daily && !ratings.rapid) ratings.classical = profile.ratings.daily;

    var archivesRes = await fetchWithTimeout(CHESSCOM_HOST + '/player/' + encodeURIComponent(user) + '/games/archives');
    if (!archivesRes.ok) throw new Error('No se pudieron listar tus partidas de Chess.com.');
    var archivesData = await archivesRes.json();
    var archives = (archivesData && archivesData.archives) || [];
    var latest = archives.slice(-3).reverse();
    var games = [];

    for (var a = 0; a < latest.length; a++) {
      if (games.length >= 45) break;
      try {
        if (!isChessComArchive(latest[a])) continue;
        var monthRes = await fetchWithTimeout(latest[a]);
        if (!monthRes.ok) continue;
        var month = await monthRes.json();
        var list = ((month && month.games) || []).slice().reverse();
        for (var i = 0; i < list.length; i++) {
          if (games.length >= 45) break;
          var g = list[i];
          if (!g || !g.pgn) continue;
          if (g.rules && g.rules !== 'chess') continue;
          var whiteName = g.white && g.white.username ? g.white.username.toLowerCase() : '';
          var blackName = g.black && g.black.username ? g.black.username.toLowerCase() : '';
          var isWhite = whiteName === user;
          var color = isWhite ? 'w' : 'b';
          if (whiteName !== user && blackName !== user) continue;
          var result = 'draw';
          if (g.white && g.white.result === 'win') result = color === 'w' ? 'win' : 'loss';
          else if (g.black && g.black.result === 'win') result = color === 'b' ? 'win' : 'loss';
          var chess = new ChessCtor();
          try { chess.loadPgn(stripMeta(truncatePgn(g.pgn))); } catch (e) { continue; }
          if (chess.history().length < 6) continue;
          games.push({
            id: g.uuid || g.url || String(games.length),
            url: g.url || '',
            pgn: stripMeta(truncatePgn(g.pgn)),
            color: color,
            opponent: isWhite ? ((g.black && g.black.username) || 'Rival') : ((g.white && g.white.username) || 'Rival'),
            opponentRating: isWhite ? (g.black && g.black.rating) : (g.white && g.white.rating),
            userRating: isWhite ? (g.white && g.white.rating) : (g.black && g.black.rating),
            result: result,
            timeControl: g.time_class,
            date: g.end_time
          });
        }
      } catch (e) {
        // Archivo mensual ilegible: se omite, como en la versión TS.
      }
    }
    return { games: games, ratings: ratings };
  }

  async function fetchGames(platform, username) {
    return platform === 'lichess' ? fetchLichess(username) : fetchChessCom(username);
  }

  /* Descarga UNA partida de Lichess por ID o URL. Pide evals=true para que
     el PGN traiga [%eval] por jugada (análisis del servidor de Lichess),
     igual que en lichess.org. La API de /api/games/user no acepta evals
     en lote; este endpoint sí: /api/game/export/<id>?evals=true */
  function lichessIdFrom(input) {
    var s = String(input || '').trim();
    var m = s.match(/lichess\.org\/(?:game\/)?([A-Za-z0-9]{8,})/);
    if (m) return m[1];
    if (/^[A-Za-z0-9]{8,}$/.test(s)) return s;
    return null;
  }

  async function fetchLichessGame(input) {
    var id = lichessIdFrom(input);
    if (!id) throw new Error('Pega un enlace de Lichess (p. ej. https://lichess.org/AbCd1234) o su ID de 8 caracteres.');
    var res = await fetchWithTimeout(LICHESS_HOST + '/api/game/export/' + encodeURIComponent(id) + '?evals=true&literate=false', 30000);
    if (res.status === 404) throw new Error('No existe la partida "' + id + '" en Lichess (¿es privada?).');
    if (!res.ok) throw new Error('Lichess no respondió. Inténtalo de nuevo en unos segundos.');
    var pgn = await res.text();
    pgn = truncatePgn(pgn);
    if (!pgn || pgn.indexOf('[Event') !== 0) throw new Error('Lichess no devolvió el PGN de esa partida.');
    return pgn;
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.api = { fetchGames: fetchGames, fetchLichessGame: fetchLichessGame, lichessIdFrom: lichessIdFrom };
})(window);

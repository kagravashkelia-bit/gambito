/* Análisis de una partida con Stockfish 19 lite (WebAssembly, en un Worker).
   - El usuario elige la profundidad (14..30, por defecto 18): se analiza
     posición a posición con `go depth <n>` de Stockfish, siempre. Antes se
     usaba un motor local de juguete a profundidad 2 (y las [%eval] de
     Lichess si las había), así que la «profundidad» no era real.
   - Una búsqueda por posición (N+1 en total): de ella salen la evaluación
     de la posición y la mejor jugada (y su línea principal) en ese punto.
   - Clasifica cada jugada por pérdida de probabilidad de victoria frente a
     la mejor jugada del motor: Brillante/Mejor/Buena/Libro/Imprecisión/
     Error/Grave, y calcula precisión y centipeones perdidos (CPL).
   - Cancelable en cualquier momento (opts.signal): se manda `stop` al
     motor y la búsqueda en curso se descarta sin confundir la siguiente.
   Devuelve posiciones (FEN), última jugada y mejor línea por ply. */
(function (global) {
  'use strict';

  var ChessCtor = global.Chess;

  var MIN_DEPTH = 14;
  var MAX_DEPTH = 30;
  var DEFAULT_DEPTH = 18;
  var ENGINE_NAME = 'Stockfish 19 lite';
  var MATE_CP = 100000;
  var CPL_CAP = 1500; // tope de cp al calcular CPL (los mates darían 100000)

  /* Worker de Stockfish junto a este script (js/engine/). Se resuelve desde
     el src de analyze.js para funcionar también si la página no está en la
     raíz del dominio. El .wasm va al lado del .js: el cargador de
     stockfish.js deriva su URL de la del worker. */
  var ENGINE_URL = (function () {
    try {
      var s = document.currentScript;
      if (s && s.src) return new URL('engine/stockfish-19-lite-single.js', s.src).href;
    } catch (e) { /* sin document (tests): ruta por defecto */ }
    return 'js/engine/stockfish-19-lite-single.js';
  })();

  function normalizeDepth(d) {
    var n = parseInt(d, 10);
    if (isNaN(n)) return DEFAULT_DEPTH;
    return Math.max(MIN_DEPTH, Math.min(MAX_DEPTH, n));
  }

  function cancelError() {
    var e = new Error('Análisis cancelado.');
    e.name = 'AbortError';
    return e;
  }

  function header(pgn, key) {
    var m = String(pgn).match(new RegExp('\\[' + key + '\\s+"([^"]*)"\\]'));
    return m ? m[1] : '';
  }

  /* Extrae las evaluaciones [%eval x.xx] del PGN (vista blancas, cp).
     Se conserva por compatibilidad: ya no se usan para analizar (manda la
     profundidad elegida en Stockfish), pero pueden seguir leyéndose. */
  function extractEvals(pgn) {
    var out = [];
    var re = /\[%eval\s+(-?[0-9]+(?:\.[0-9]+)?)\s*\]/g;
    var m;
    while ((m = re.exec(pgn)) !== null) out.push(parseFloat(m[1]) * 100);
    return out;
  }

  function winPct(cpWhite) {
    // Sigmoide tipo Lichess: win% = 50 + 50 * (2/(1+exp(-0.00368208*cp)) - 1)
    var x = Math.max(-1500, Math.min(1500, cpWhite));
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * x)) - 1);
  }

  function accuracyFromWinDrops(drops) {
    // drop = pérdida de win% (0..100). Precisión por jugada (fórmula Lichess):
    // accuracy = 103.1668*exp(-0.04354*drop) - 3.1669, acotada a [0,100].
    if (!drops.length) return 100;
    var sum = 0;
    drops.forEach(function (d) {
      var a = 103.1668 * Math.exp(-0.04354 * Math.max(0, d)) - 3.1669;
      sum += Math.max(0, Math.min(100, a));
    });
    return Math.round(sum / drops.length);
  }

  var LABELS = {
    brilliant: { text: 'Brillante', icon: '!!', tone: 'brilliant' },
    best: { text: 'Mejor jugada', icon: '★', tone: 'best' },
    good: { text: 'Buena', icon: '✓', tone: 'good' },
    book: { text: 'De libro', icon: '📖', tone: 'book' },
    inaccuracy: { text: 'Imprecisión', icon: '?!', tone: 'inaccuracy' },
    mistake: { text: 'Error', icon: '?', tone: 'mistake' },
    blunder: { text: 'Grave', icon: '??', tone: 'blunder' }
  };

  function classify(drop, isBest, cantLoseMuch, ply) {
    if (ply <= 14 && drop < 5) return 'book';
    if (isBest && drop < 2) return 'best';
    if (drop < 5) return 'good';
    if (drop < 10) return 'inaccuracy';
    if (drop < 20) return 'mistake';
    return 'blunder';
  }

  /* ¿La jugada entrega material que el rival puede capturar al momento? */
  function isSacrifice(beforeGame, move) {
    if (!move || move.captured) return false;
    if (move.piece !== 'n' && move.piece !== 'b' && move.piece !== 'r' && move.piece !== 'q') return false;
    try {
      var g = new ChessCtor(beforeGame.fen());
      g.move(move.san);
      return g.moves({ verbose: true }).some(function (r) { return r.to === move.to; });
    } catch (e) { return false; }
  }

  function clampCp(cp) {
    return Math.max(-CPL_CAP, Math.min(CPL_CAP, cp));
  }

  /* UCI -> SAN sobre una posición dada (null si UCI no es legal ahí). */
  function uciToSan(fen, uci) {
    if (!uci || uci.length < 4) return null;
    var g = new ChessCtor(fen);
    var ms = g.moves({ verbose: true });
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (m.from === uci.slice(0, 2) && m.to === uci.slice(2, 4) &&
          (m.promotion || '') === (uci.slice(4) || '')) return m.san;
    }
    return null;
  }

  function pvToSan(fen, pvUci) {
    var g = new ChessCtor(fen);
    var out = [];
    for (var i = 0; i < pvUci.length && i < 12; i++) {
      var san = uciToSan(g.fen(), pvUci[i]);
      if (!san) break;
      out.push(san);
      g.move(san);
    }
    return out;
  }

  function terminalEvalWhite(game) {
    if (game.isCheckmate()) return game.turn() === 'w' ? -MATE_CP : MATE_CP;
    return 0; // ahogado o tablas por regla
  }

  /* ---------------- Worker de Stockfish (UCI), un solo motor global ------ */

  var sfWorker = null;
  var sfReady = null;      // promesa del handshake uci/isready
  var sfStartWait = null;  // {resolve, reject} mientras arranca
  var sfPending = null;    // job de búsqueda en curso, si lo hay
  var sfChain = Promise.resolve(); // cola: una búsqueda cada vez, tras drenar

  function parseInfo(line) {
    if (/\bmultipv\s+([2-9]\d*)\b/.test(line)) return null;
    var m = line.match(/^info depth (\d+).*?\bscore (cp|mate) (-?\d+) .*?\bpv (\S+(?: \S+)*)$/);
    if (!m) return null;
    return { depth: parseInt(m[1], 10), type: m[2], value: parseInt(m[3], 10), pv: m[4].split(/\s+/) };
  }

  /* Puntuación del motor (vista del bando que mueve) a centipeones. */
  function scoreToCp(info) {
    if (!info) return 0;
    if (info.type === 'cp') return info.value;
    if (info.value === 0) return 0;
    var sign = info.value > 0 ? 1 : -1;
    return sign * (MATE_CP - Math.min(Math.abs(info.value), 1000));
  }

  function sfCleanupJob(job) {
    if (job.signal && job.onAbort) {
      try { job.signal.removeEventListener('abort', job.onAbort); } catch (e) {}
      job.onAbort = null;
    }
  }

  function sfFail(err) {
    var w = sfWorker;
    sfWorker = null;
    sfReady = null;
    if (sfStartWait) {
      var sw = sfStartWait;
      sfStartWait = null;
      sw.reject(err);
    }
    var job = sfPending;
    sfPending = null;
    if (job) {
      if (!job.dead) job.reject(err);
      if (job.drainResolve) job.drainResolve();
    }
    if (w) {
      try { w.onmessage = null; w.onerror = null; w.onmessageerror = null; w.terminate(); } catch (e) {}
    }
  }

  function sfOnLine(line) {
    if (sfStartWait) {
      if (line === 'uciok') {
        // Tablero de 64 MB y un hilo: el build lite es monohilo a propósito
        // (no necesita aislamiento cross-origin); lo dejamos explícito.
        sfWorker.postMessage('setoption name Hash value 64');
        sfWorker.postMessage('setoption name Threads value 1');
        sfWorker.postMessage('ucinewgame');
        sfWorker.postMessage('isready');
      } else if (line === 'readyok') {
        var sw = sfStartWait;
        sfStartWait = null;
        sw.resolve();
      }
      return; // banner y demás líneas de arranque: se ignoran
    }
    var job = sfPending;
    if (!job) return; // líneas residuales de una búsqueda cancelada
    if (line.indexOf('info ') === 0) {
      var info = parseInfo(line);
      if (info && !job.dead) job.info = info;
    } else if (line.indexOf('bestmove') === 0) {
      sfPending = null;
      var parts = line.split(/\s+/);
      var uci = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
      if (job.drainResolve) job.drainResolve();
      if (!job.dead) job.resolve({ uci: uci, info: job.info });
    }
  }

  function sfEnsure() {
    if (sfWorker && sfReady) return sfReady;
    if (typeof Worker === 'undefined') {
      return Promise.reject(new Error('Tu navegador no permite Workers: no se puede usar ' + ENGINE_NAME + '.'));
    }
    sfReady = new Promise(function (resolve, reject) {
      var w;
      try {
        w = new Worker(ENGINE_URL);
      } catch (e) {
        reject(new Error('No se pudo cargar ' + ENGINE_NAME + ': ' + e.message));
        return;
      }
      sfWorker = w;
      sfStartWait = { resolve: resolve, reject: reject };
      w.onmessage = function (e) { sfOnLine(String(e.data)); };
      w.onerror = function () {
        sfFail(new Error('No se pudo cargar ' + ENGINE_NAME + ' (' + ENGINE_URL + '). Revisa tu conexión y recarga la página.'));
      };
      w.onmessageerror = function () {
        sfFail(new Error(ENGINE_NAME + ' dejó de responder. Recarga la página e inténtalo de nuevo.'));
      };
      w.postMessage('uci');
      setTimeout(function () {
        if (sfStartWait) {
          sfFail(new Error(ENGINE_NAME + ' no respondió al arrancar. Recarga la página e inténtalo de nuevo.'));
        }
      }, 30000);
    });
    // Si el arranque falla se permite reintentar con un Worker nuevo.
    sfReady.catch(function () { sfWorker = null; sfReady = null; });
    return sfReady;
  }

  /* Ejecuta (cuando toca en la cola) una búsqueda. Devuelve una promesa que
     se resuelve cuando el motor ha drenado la búsqueda (bestmove), aunque
     el llamante ya haya recibido el rechazo por cancelación. */
  function sfRun(job, fen, depth) {
    if (job.dead) { sfCleanupJob(job); return Promise.resolve(); }
    return sfEnsure().then(function () {
      if (job.dead) { sfCleanupJob(job); return undefined; }
      return new Promise(function (resolve) {
        job.drainResolve = function () { sfCleanupJob(job); resolve(); };
        job.started = true;
        sfPending = job;
        sfWorker.postMessage('position fen ' + fen);
        sfWorker.postMessage('go depth ' + depth);
      });
    }, function (err) {
      if (!job.dead) job.reject(err);
      sfCleanupJob(job);
    });
  }

  function sfSearch(fen, depth, signal) {
    var job = {
      started: false, dead: false, info: null,
      resolve: null, reject: null, drainResolve: null,
      signal: signal || null, onAbort: null
    };
    var outer = new Promise(function (res, rej) { job.resolve = res; job.reject = rej; });
    if (signal && signal.aborted) {
      job.dead = true;
      job.reject(cancelError());
      return outer;
    }
    if (signal) {
      job.onAbort = function () {
        if (job.dead) return;
        job.dead = true;
        if (job.started && sfPending === job && sfWorker) {
          try { sfWorker.postMessage('stop'); } catch (e) {}
        }
        job.reject(cancelError());
      };
      signal.addEventListener('abort', job.onAbort, { once: true });
    }
    var run = sfChain.then(function () { return sfRun(job, fen, depth); });
    sfChain = run.then(function () {}, function () {});
    return outer;
  }

  /* ---------------- Análisis completo de una partida -------------------- */

  /* Analiza un PGN. opts: { depth (14..30, defecto 18), onProgress(done,
     total), signal }. Devuelve una promesa con el análisis completo. */
  async function analyzePgn(pgn, opts) {
    opts = opts || {};
    var depth = normalizeDepth(opts.depth);
    var onProgress = opts.onProgress || function () {};
    var signal = opts.signal || null;

    var game = new ChessCtor();
    try { game.loadPgn(pgn); } catch (e) { throw new Error('No pude leer el PGN: ' + e.message); }
    var history = game.history({ verbose: true });
    if (!history.length) throw new Error('El PGN no contiene jugadas.');

    var headers = {
      event: header(pgn, 'Event'), date: header(pgn, 'Date'),
      white: header(pgn, 'White'), black: header(pgn, 'Black'),
      whiteElo: header(pgn, 'WhiteElo'), blackElo: header(pgn, 'BlackElo'),
      result: header(pgn, 'Result'), site: header(pgn, 'Site'),
      timeControl: header(pgn, 'TimeControl'), fen: header(pgn, 'FEN')
    };

    var fenHeader = header(pgn, 'FEN');
    var startGame = fenHeader ? new ChessCtor(fenHeader) : new ChessCtor();
    var startFen = startGame.fen();

    // Posiciones y jugadas (replay)
    var replay = fenHeader ? new ChessCtor(fenHeader) : new ChessCtor();
    var positions = [replay.fen()];
    var moves = [];
    history.forEach(function (h) {
      var before = replay.fen();
      var mv = replay.move(h.san);
      positions.push(replay.fen());
      moves.push({
        san: mv.san, from: mv.from, to: mv.to, color: mv.color, piece: mv.piece,
        captured: mv.captured || null, promotion: mv.promotion || null,
        before: before, after: replay.fen()
      });
    });

    // Una búsqueda de Stockfish por posición: evaluación (vista blancas, cp)
    // y mejor jugada de ese punto, a la profundidad elegida.
    var evals = [];
    var bests = [];
    for (var i = 0; i < positions.length; i++) {
      if (signal && signal.aborted) throw cancelError();
      var fen = positions[i];
      var posGame = new ChessCtor(fen);
      if (posGame.isGameOver()) {
        evals[i] = terminalEvalWhite(posGame);
        bests[i] = null;
      } else {
        var res = await sfSearch(fen, depth, signal);
        var cpMover = scoreToCp(res.info);
        var cpWhite = fen.split(' ')[1] === 'w' ? cpMover : -cpMover;
        evals[i] = cpWhite;
        bests[i] = res.uci ? {
          uci: res.uci,
          san: uciToSan(fen, res.uci),
          cpWhite: cpWhite,
          pvSan: res.info ? pvToSan(fen, res.info.pv) : [],
          depthReached: res.info ? res.info.depth : 0
        } : null;
      }
      onProgress(i + 1, positions.length);
    }

    // Clasificación y métricas, comparando la mejor jugada con la realizada.
    var perPly = [];
    var stats = {
      w: { drops: [], cpl: [], counts: {} },
      b: { drops: [], cpl: [], counts: {} }
    };
    for (var p2 = 0; p2 < history.length; p2++) {
      var mover = moves[p2].color;
      var sign = mover === 'w' ? 1 : -1;
      var best = bests[p2];
      var bestCpWhite = best ? best.cpWhite : evals[p2];
      var afterCp = evals[p2 + 1];
      var playedUci = moves[p2].from + moves[p2].to + (moves[p2].promotion || '');
      var isBest = !!(best && best.uci === playedUci);
      var cpl = isBest ? 0 : Math.max(0, (clampCp(bestCpWhite) - clampCp(afterCp)) * sign);
      var drop = isBest ? 0 : Math.max(0, winPct(bestCpWhite * sign) - winPct(afterCp * sign));
      var label = classify(drop, isBest, false, p2);
      // «De libro» es solo la heurística de apertura: un mate de la mejor
      // jugada del motor es «Mejor» (o Brillante si además sacrifica).
      if (label === 'book' && isBest && moves[p2].san.indexOf('#') >= 0) label = 'best';
      if (label === 'best' && isBest && isSacrifice(new ChessCtor(moves[p2].before), moves[p2])) {
        label = 'brilliant';
      }
      perPly.push({
        ply: p2, san: moves[p2].san, color: mover, label: label,
        drop: Math.round(drop * 10) / 10, cpl: Math.round(cpl),
        evalAfter: Math.round(afterCp), winAfter: Math.round(winPct(afterCp) * 10) / 10,
        bestSan: best ? best.san : null,
        pvSan: best ? best.pvSan : [],
        depthReached: best ? (best.depthReached || depth) : depth
      });
      stats[mover].drops.push(drop);
      stats[mover].cpl.push(cpl);
      stats[mover].counts[label] = (stats[mover].counts[label] || 0) + 1;
    }

    function sideStats(s) {
      var avgCpl = s.cpl.length ? Math.round(s.cpl.reduce(function (a, b) { return a + b; }, 0) / s.cpl.length) : 0;
      return {
        accuracy: accuracyFromWinDrops(s.drops),
        avgCpl: avgCpl,
        counts: s.counts
      };
    }

    return {
      headers: headers,
      startFen: startFen,
      moves: moves,
      positions: positions,
      evals: evals,           // por posición, vista blancas (cp)
      perPly: perPly,
      hasLichessEvals: false, // ya no se usan: siempre Stockfish a la profundidad elegida
      engineName: ENGINE_NAME,
      depth: depth,
      white: sideStats(stats.w),
      black: sideStats(stats.b),
      result: headers.result || (game.isGameOver() ? (game.isCheckmate() ? (moves[moves.length - 1].color === 'w' ? '1-0' : '0-1') : '1/2-1/2') : '*'),
      totalPlies: history.length
    };
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.analyze = {
    analyzePgn: analyzePgn,
    winPct: winPct,
    extractEvals: extractEvals,
    LABELS: LABELS,
    MIN_DEPTH: MIN_DEPTH,
    MAX_DEPTH: MAX_DEPTH,
    DEFAULT_DEPTH: DEFAULT_DEPTH,
    ENGINE_NAME: ENGINE_NAME,
    normalizeDepth: normalizeDepth
  };
})(window);

/* Análisis de una partida, en JavaScript puro (estilo Lichess).
   - Lee las evaluaciones [%eval] del PGN si la partida viene de Lichess
     (ChessCtor.loadPgn conserva los comentarios, pero history() no los
     expone: se extraen recorriendo el texto del PGN).
   - Si no hay evals, analiza posición a posición con el motor local
     (rankMoves, profundidad 2) en trozos asíncronos para no congelar la UI.
   - Clasifica cada jugada por pérdida de probabilidad de victoria:
     Brillante(opcional)/Mejor/Buena/Libro/Imprecisión/Error/Grave,
     calcula precisión y centipeones perdidos (CPL) por jugador.
   - Devuelve posiciones (FEN), última jugada y mejor línea por ply. */
(function (global) {
  'use strict';

  var ChessCtor = global.Chess;
  var engine = global.Gambito.engine;

  function header(pgn, key) {
    var m = String(pgn).match(new RegExp('\\[' + key + '\\s+"([^"]*)"\\]'));
    return m ? m[1] : '';
  }

  /* Extrae las evaluaciones [%eval x.xx] y [%clk ...] en el orden en que
     aparecen tras cada jugada. Lichess escribe el eval en peones desde el
     punto de vista de las BLANCAS, tras cada media jugada. */
  function extractEvals(pgn) {
    var out = [];
    var re = /\[%eval\s+(-?[0-9]+(?:\.[0-9]+)?)\s*\]/g;
    var m;
    while ((m = re.exec(pgn)) !== null) out.push(parseFloat(m[1]) * 100);
    return out; // centipeones, vista blancas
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
    if (isBest && drop < 2) {
      // Brillante: la mejor jugada y además es sacrificio o única que no pierde.
      return 'best';
    }
    if (drop < 5) return 'good';
    if (drop < 10) return 'inaccuracy';
    if (drop < 20) return 'mistake';
    return 'blunder';
  }

  /* ¿La jugada pierde material / es sacrificio? (para «Brillante») */
  function isSacrifice(beforeGame, move) {
    if (!move || !move.captured) {
      // Sacrificio típico: pieza menor entregada sin captura inmediata.
      if (move && (move.piece === 'n' || move.piece === 'b' || move.piece === 'r' || move.piece === 'q')) {
        try {
          var g = new ChessCtor(beforeGame.fen());
          g.move(move.san);
          var replies = g.moves({ verbose: true }).filter(function (r) { return r.to === move.to; });
          return replies.length > 0;
        } catch (e) { return false; }
      }
      return false;
    }
    return false;
  }

  /* Analiza un PGN. opts: { depth, onProgress(done,total), signal }
     Devuelve una promesa con el análisis completo. */
  async function analyzePgn(pgn, opts) {
    opts = opts || {};
    var depth = opts.depth || 2;
    var onProgress = opts.onProgress || function () {};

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

    var lichessEvals = extractEvals(pgn); // por ply, vista blancas
    var hasLichessEvals = lichessEvals.length >= history.length;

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

    // Eval antes de la primera jugada (vista blancas, cp)
    var evals = [null]; // índice 0 = posición inicial
    var bests = [null]; // mejor jugada (SAN) en cada posición
    var cpls = [];      // pérdida en cp por ply (vista del que mueve)
    var drops = [];     // caída de win% por ply

    function evalToWhite(idx) {
      // idx = posición tras `idx` plies
      if (hasLichessEvals) return lichessEvals[Math.min(idx - 1, lichessEvals.length - 1)];
      return null;
    }

    if (hasLichessEvals) {
      // Lichess no da eval de la posición inicial: se estima en 0 (inicio) o
      // se calcula con el motor local si hay FEN inicial.
      evals[0] = fenHeader ? engine.evaluate(startGame) : 0;
      for (var i = 1; i <= history.length; i++) evals[i] = evalToWhite(i);
      // Mejor jugada: sin línea de Lichess en el PGN; se marca null y la
      // clasificación usa solo la caída de win% (como Lichess al no haber PV).
      for (var j = 0; j <= history.length; j++) bests[j] = null;
    } else {
      // Análisis con motor local, ply a ply, cediendo el hilo cada jugada.
      var g = fenHeader ? new ChessCtor(fenHeader) : new ChessCtor();
      evals[0] = engine.evaluate(g);
      for (var p = 0; p < history.length; p++) {
        if (opts.signal && opts.signal.aborted) throw new Error('Análisis cancelado.');
        var ranking = engine.rankMoves(g.fen(), depth, 25000, 5);
        bests[p] = ranking.length ? ranking[0] : null;
        var played = history[p];
        g.move(played.san);
        evals[p + 1] = engine.evaluate(g);
        /* La eval tras la jugada debe compararse con el valor de la MEJOR
           jugada, no con la eval estática: si hay ranking, se usa su cp. */
        if (ranking.length) {
          var bestCpWhite = ranking[0].cp * (played.color === 'w' ? 1 : -1);
          evals[p + 1] = bestCpWhite === null ? evals[p + 1] : evals[p + 1];
          bests[p].cpWhite = bestCpWhite;
        }
        onProgress(p + 1, history.length);
        await new Promise(function (r) { setTimeout(r, 0); });
      }
      bests[history.length] = null;
    }

    // Clasificación y métricas
    var perPly = [];
    var stats = {
      w: { drops: [], cpl: [], counts: {} },
      b: { drops: [], cpl: [], counts: {} }
    };
    for (var p2 = 0; p2 < history.length; p2++) {
      var mover = moves[p2].color;
      var sign = mover === 'w' ? 1 : -1;
      var beforeCp = evals[p2] * 1;
      var afterCp = evals[p2 + 1];
      var cpl = Math.max(0, (beforeCp - afterCp) * sign);
      // En posiciones ganadas/perdidas por mucho, el CPL contra la mejor
      // jugada es más justo (Lichess): si hay mejor jugada conocida, su
      // valor sustituye a la eval estática tras la jugada.
      if (!hasLichessEvals && bests[p2]) {
        var bestAfter = bests[p2].cpWhite;
        cpl = Math.max(0, (bestAfter - afterCp) * sign);
      }
      var drop = Math.max(0, winPct(beforeCp * sign) - winPct(afterCp * sign));
      if (!hasLichessEvals && bests[p2]) {
        var bestDropBase = winPct(bests[p2].cpWhite * sign);
        drop = Math.max(0, bestDropBase - winPct(afterCp * sign));
      }
      var isBest = !hasLichessEvals && bests[p2] && bests[p2].san === moves[p2].san;
      var label = classify(drop, isBest, false, p2);
      if (label === 'best' && isBest) {
        var bg = new ChessCtor(moves[p2].before);
        if (isSacrifice(bg, history[p2])) label = 'brilliant';
      }
      perPly.push({
        ply: p2, san: moves[p2].san, color: mover, label: label,
        drop: Math.round(drop * 10) / 10, cpl: Math.round(cpl),
        evalAfter: Math.round(afterCp), winAfter: Math.round(winPct(afterCp) * 10) / 10,
        bestSan: bests[p2] ? bests[p2].san : null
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
      hasLichessEvals: hasLichessEvals,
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
    LABELS: LABELS
  };
})(window);

/* Motor del clon, en JavaScript puro.
   Evaluación por material + tablas de posición, búsqueda negamax con
   quiescencia, libro de aperturas propio (tus jugadas reales), bonificaciones
   por estilo y tasa de error calibrada con tus partidas. Misma lógica que
   la versión TypeScript. */
(function (global) {
  'use strict';

  var ChessCtor = global.Chess;
  var FILES = 'abcdefgh';
  var PIECE_VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

  var PST_PAWN = [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
    5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, -5, -10, 0, 0, -10, -5, 5,
    5, 10, 10, -20, -20, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0
  ];
  var PST_KNIGHT = [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50
  ];
  var PST_BISHOP = [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -20, -10, -10, -10, -10, -10, -10, -20
  ];
  var PST_ROOK = [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 5, 5, 0, 0, 0
  ];
  var PST_QUEEN = [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20
  ];
  var PST_KING_MID = [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 30, 10, 0, 0, 10, 30, 20
  ];
  var PST = { p: PST_PAWN, n: PST_KNIGHT, b: PST_BISHOP, r: PST_ROOK, q: PST_QUEEN, k: PST_KING_MID };

  function squareIndex(file, rank, color) {
    // rank 0 = fila 8 en el array del tablero; las tablas van desde blancas
    return color === 'w' ? (7 - rank) * 8 + file : rank * 8 + file;
  }

  function pathClear(board, f0, r0, f1, r1) {
    var df = Math.sign(f1 - f0);
    var dr = Math.sign(r1 - r0);
    var f = f0 + df;
    var r = r0 + dr;
    while (f !== f1 || r !== r1) {
      if (board[r][f]) return false;
      f += df;
      r += dr;
    }
    return true;
  }

  function attacksSquare(game, target, by) {
    var tf = FILES.indexOf(target[0]);
    var tr = Number(target[1]) - 1;
    var board = game.board();
    for (var r = 0; r < 8; r++) {
      for (var f = 0; f < 8; f++) {
        var piece = board[r][f];
        if (!piece || piece.color !== by) continue;
        var df = tf - f;
        var dr = tr - (7 - r);
        var adf = Math.abs(df);
        var adr = Math.abs(dr);
        var hit = false;
        if (piece.type === 'p') {
          var dir = by === 'w' ? 1 : -1;
          hit = Math.abs(df) === 1 && dr === dir;
        } else if (piece.type === 'n') {
          hit = (adf === 1 && adr === 2) || (adf === 2 && adr === 1);
        } else if (piece.type === 'k') {
          hit = adf <= 1 && adr <= 1 && adf + adr > 0;
        } else if (piece.type === 'b') {
          hit = adf === adr && adf > 0 && pathClear(board, f, 7 - r, tf, tr);
        } else if (piece.type === 'r') {
          hit = (df === 0 || dr === 0) && adf + adr > 0 && pathClear(board, f, 7 - r, tf, tr);
        } else if (piece.type === 'q') {
          hit = (adf === adr || df === 0 || dr === 0) && adf + adr > 0 && pathClear(board, f, 7 - r, tf, tr);
        }
        // (sin cambios: el desajuste venía del ORDEN de generación de moves,
        //  no de esta función; ver _pseudoMoves)
        if (hit) return true;
      }
    }
    return false;
  }

  function findKing(game, color) {
    var board = game.board();
    for (var r = 0; r < 8; r++) {
      for (var f = 0; f < 8; f++) {
        var p = board[r][f];
        if (p && p.type === 'k' && p.color === color) return FILES[f] + (8 - r);
      }
    }
    return null;
  }

  function kingAttackers(game, color) {
    var king = findKing(game, color === 'w' ? 'b' : 'w');
    if (!king) return 0;
    var tf = FILES.indexOf(king[0]);
    var tr = Number(king[1]) - 1;
    var count = 0;
    for (var df = -1; df <= 1; df++) {
      for (var dr = -1; dr <= 1; dr++) {
        var f = tf + df;
        var r = tr + dr;
        if (f < 0 || f > 7 || r < 0 || r > 7) continue;
        if (attacksSquare(game, FILES[f] + (r + 1), color)) count += 1;
      }
    }
    return count;
  }

  /* Evaluación en centipeones desde el punto de vista de las blancas. */
  function evaluate(game) {
    var terminal = game._terminalState ? game._terminalState() : null;
    if (terminal === 'mate') return game.turn() === 'w' ? -100000 : 100000;
    if (terminal === 'stalemate') return 0;
    var drawn = game._drawByRules ? game._drawByRules() : game.isDraw();
    if (drawn) return 0;
    var score = 0;
    var board = game.board();
    var whiteBishops = 0, blackBishops = 0;
    for (var r = 0; r < 8; r++) {
      for (var f = 0; f < 8; f++) {
        var p = board[r][f];
        if (!p) continue;
        var sign = p.color === 'w' ? 1 : -1;
        var idx = squareIndex(f, 7 - r, p.color);
        score += sign * (PIECE_VALUE[p.type] + PST[p.type][idx]);
        if (p.type === 'b') { if (p.color === 'w') whiteBishops++; else blackBishops++; }
      }
    }
    if (whiteBishops >= 2) score += 30;
    if (blackBishops >= 2) score -= 30;
    var mobility = game._legalMovesCount ? game._legalMovesCount() : game.moves().length;
    score += mobility * (game.turn() === 'w' ? 1.5 : -1.5);
    return score;
  }

  function orderKey(m) {
    var s = 0;
    if (m.captured) s += 100 + (PIECE_VALUE[m.captured] || 0);
    if (m.promotion) s += 800;
    if (m.san.indexOf('+') >= 0) s += 50;
    return s;
  }

  function quiescence(game, alpha, beta, depth, ctx) {
    var turn = game.turn();
    var stand = evaluate(game) * (turn === 'w' ? 1 : -1);
    if (depth === 0 || ctx.nodes > ctx.budget) return stand;
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    var moves = game.moves({ verbose: true }).filter(function (m) { return m.captured || m.promotion; });
    moves.sort(function (a, b) { return orderKey(b) - orderKey(a); });
    for (var i = 0; i < moves.length; i++) {
      if (ctx.nodes++ > ctx.budget) break;
      game.move(moves[i].san);
      var score = -quiescence(game, -beta, -alpha, depth - 1, ctx);
      game.undo();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function negamax(game, depth, alpha, beta, ctx) {
    if (depth === 0 || ctx.nodes > ctx.budget) return quiescence(game, alpha, beta, 2, ctx);
    var moves = game.moves({ verbose: true });
    if (!moves.length) {
      if (game.isCheckmate()) return -99000 + depth;
      return 0;
    }
    moves.sort(function (a, b) { return orderKey(b) - orderKey(a); });
    var best = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      if (ctx.nodes++ > ctx.budget) break;
      game.move(moves[i].san);
      var score = -negamax(game, depth - 1, -beta, -alpha, ctx);
      game.undo();
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best === -Infinity ? quiescence(game, alpha, beta, 2, ctx) : best;
  }

  function searchBest(fen, depth, budget) {
    budget = budget === undefined ? 20000 : budget;
    var game = new ChessCtor(fen);
    if (game.isGameOver()) return null;
    var ctx = { nodes: 0, budget: budget, botColor: game.turn() };
    var moves = game.moves({ verbose: true });
    moves.sort(function (a, b) { return orderKey(b) - orderKey(a); });
    var best = null;
    var alpha = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      game.move(moves[i].san);
      var score = -negamax(game, depth - 1, -Infinity, -alpha, ctx);
      game.undo();
      if (!best || score > best.score) best = { san: moves[i].san, score: score };
      if (score > alpha) alpha = score;
      if (ctx.nodes > ctx.budget) break;
    }
    return best;
  }

  function pickWeighted(entries) {
    var total = entries.reduce(function (s, e) { return s + e.weight; }, 0);
    var r = Math.random() * total;
    for (var i = 0; i < entries.length; i++) {
      r -= entries[i].weight;
      if (r <= 0) return entries[i].san;
    }
    return entries[entries.length - 1].san;
  }

  function styleParams(profile) {
    var s = profile.scores;
    return {
      aggression: s.aggression / 100,
      tactics: s.tactics / 100,
      opening: s.opening / 100,
      endgame: s.endgame / 100,
      risk: s.risk / 100,
      solidity: s.solidity / 100
    };
  }

  function materialDiff(game, color) {
    var diff = 0;
    game.board().forEach(function (row) {
      row.forEach(function (p) {
        if (!p) return;
        var v = PIECE_VALUE[p.type] / 100;
        diff += p.color === color ? v : -v;
      });
    });
    return diff;
  }

  function styleBonus(game, move, profile) {
    var p = styleParams(profile);
    var ply = game.history().length;
    var botColor = game.turn() === 'w' ? 'b' : 'w';
    var bonus = 0;

    if (move.captured) bonus += 34 * p.aggression + 22 * p.tactics;
    if (game.isCheck()) bonus += 30 * p.aggression + 26 * p.tactics;
    if (move.flags.indexOf('k') >= 0 || move.flags.indexOf('q') >= 0) bonus += 45 * p.solidity;
    if (move.piece === 'q' && ply < 16) bonus += 55 * p.risk;
    if ((move.piece === 'n' || move.piece === 'b') && ply < 24) bonus += 16 * p.opening;
    if (move.piece === 'k' && move.flags.indexOf('k') < 0 && move.flags.indexOf('q') < 0 && ply < 50) bonus -= 30 * p.solidity;
    if (move.piece === 'p') {
      var toRank = Number(move.to[1]);
      var advancing = botColor === 'w' ? toRank : 9 - toRank;
      if (advancing >= 5) bonus += 18 * p.aggression + 8 * p.risk;
    }
    var enemyKing = findKing(game, botColor === 'w' ? 'b' : 'w');
    if (enemyKing && ply < 60) {
      var kf = FILES.indexOf(enemyKing[0]);
      var kr = Number(enemyKing[1]) - 1;
      var tf = FILES.indexOf(move.to[0]);
      var tr = Number(move.to[1]) - 1;
      if (Math.abs(tf - kf) <= 2 && Math.abs(tr - kr) <= 2) bonus += 22 * p.aggression;
    }
    if (materialDiff(game, botColor) >= 2 && (move.captured || ply > 50)) {
      bonus += 20 * p.endgame + 10 * p.solidity;
    }
    var whiteKing = findKing(game, 'w');
    var blackKing = findKing(game, 'b');
    if (whiteKing && blackKing && botColor === 'w') {
      bonus += kingAttackers(game, 'w') * 1.2 * p.aggression;
    }
    return bonus;
  }

  function describe(move, profile, book) {
    if (book) return 'Sale de tu propio repertorio: esta jugada la has hecho tú en partidas reales.';
    var p = styleParams(profile);
    if (move.san.indexOf('#') >= 0 || move.san.indexOf('+') >= 0) return 'Tu clon busca el jaque: es lo primero que mira en el tablero.';
    if (move.captured && p.aggression > 0.6) return 'Cambia material sin dudar — captura con ' + move.san + '. Coherente con su estilo agresivo.';
    if (move.captured) return 'Simplifica el material: tu clon prioriza posiciones limpias.';
    if (move.flags.indexOf('k') >= 0 || move.flags.indexOf('q') >= 0) return 'Pone al rey a salvo antes de arriesgar. Puro instinto de solidez.';
    if (move.piece === 'q' && p.risk > 0.5) return 'Activa la dama pronto: le puede la impaciencia.';
    if (move.piece === 'p') return 'Gana espacio con el peón, como en tus partidas.';
    return 'Jugada de desarrollo tranquila, fiel a tu repertorio.';
  }

  function chooseBotMove(profile, fen, historySan) {
    var game = new ChessCtor(fen);
    if (game.isGameOver()) return null;
    var legal = game.moves({ verbose: true });

    // 1) Libro de aperturas: sus propias jugadas en posiciones que ha jugado.
    if (historySan.length <= 10) {
      var key = historySan.join(' ');
      if (key) {
        var lines = profile.book.filter(function (b) { return b.line === key; });
        if (lines.length) {
          var valid = lines.filter(function (l) {
            return legal.some(function (m) { return m.san === l.next; });
          });
          if (valid.length) {
            var san = pickWeighted(valid.map(function (l) { return { san: l.next, weight: l.count }; }));
            var m = null;
            legal.forEach(function (x) { if (x.san === san) m = x; });
            return {
              san: m.san, from: m.from, to: m.to, promotion: m.promotion,
              comment: describe(m, profile, true), fromBook: true, quality: 'fiel'
            };
          }
        }
      }
    }

    // 2) Búsqueda con su fuerza.
    var depth = profile.rating >= 1800 ? 3 : profile.rating >= 1200 ? 2 : 1;
    var budget = profile.rating >= 1800 ? 14000 : 7000;
    var ctx = { nodes: 0, budget: budget, botColor: game.turn() };
    var ordered = legal.slice().sort(function (a, b) { return orderKey(b) - orderKey(a); });
    var scored = [];

    for (var i = 0; i < ordered.length; i++) {
      var mv = ordered[i];
      game.move(mv.san);
      var raw = -negamax(game, depth - 1, -Infinity, Infinity, ctx);
      var bonus = styleBonus(game, mv, profile);
      game.undo();
      scored.push({ move: mv, score: raw, total: raw + bonus + (Math.random() - 0.5) * 26 });
      if (ctx.nodes > budget) break;
    }
    if (!scored.length) return null;

    // 3) Frecuencia de errores calibrada con sus partidas reales.
    var userMovesPerGame = Math.max(12, profile.avgGameLength / 2);
    var blunderChance = Math.min(0.16, Math.max(0.006, (profile.blunderPerGame / userMovesPerGame) * 0.95));
    if (Math.random() < blunderChance) {
      var sorted = scored.slice().sort(function (a, b) { return a.score - b.score; });
      var pool = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.25)));
      var pick = pool[Math.floor(Math.random() * pool.length)].move;
      return {
        san: pick.san, from: pick.from, to: pick.to, promotion: pick.promotion,
        comment: 'Error de cálculo: así se le escapan partidas en tu rango. Tu clon tiene las mismas fugas.',
        fromBook: false, quality: 'error'
      };
    }

    scored.sort(function (a, b) { return b.total - a.total; });
    var best = scored[0];
    return {
      san: best.move.san, from: best.move.from, to: best.move.to, promotion: best.move.promotion,
      comment: describe(best.move, profile, false), fromBook: false, quality: 'fiel'
    };
  }

  function botDepthFor(rating) {
    return rating >= 1800 ? 3 : rating >= 1200 ? 2 : 1;
  }

  /* Ranking de jugadas candidatas para el análisis (estilo Lichess):
     puntúa cada jugada legal con la búsqueda negamax y devuelve las mejores
     en centipeones desde el punto de vista del bando que mueve. */
  function rankMoves(fen, depth, budget, limit) {
    depth = depth === undefined ? 2 : depth;
    budget = budget === undefined ? 25000 : budget;
    limit = limit === undefined ? 5 : limit;
    var game = new ChessCtor(fen);
    if (game.isGameOver()) return [];
    var ctx = { nodes: 0, budget: budget, botColor: game.turn() };
    var moves = game.moves({ verbose: true });
    moves.sort(function (a, b) { return orderKey(b) - orderKey(a); });
    var scored = [];
    var alpha = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      game.move(moves[i].san);
      var score = depth <= 1 ? evaluate(game) * (ctx.botColor === 'w' ? 1 : -1)
        : -negamax(game, depth - 1, -Infinity, -alpha, ctx);
      game.undo();
      scored.push({ san: moves[i].san, from: moves[i].from, to: moves[i].to, cp: score });
      if (score > alpha) alpha = score;
      if (ctx.nodes > budget && scored.length >= 3) break;
    }
    scored.sort(function (a, b) { return b.cp - a.cp; });
    return scored.slice(0, limit);
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.engine = {
    PIECE_VALUE: PIECE_VALUE,
    evaluate: evaluate,
    searchBest: searchBest,
    rankMoves: rankMoves,
    chooseBotMove: chooseBotMove,
    botDepthFor: botDepthFor
  };
})(window);

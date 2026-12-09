/* Análisis de estilo a partir de partidas reales, en JavaScript puro.
   Misma lógica y calibración que profile.ts. */
(function (global) {
  'use strict';

  var ChessCtor = global.Chess;
  var VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

  function clamp(n, lo, hi) {
    lo = lo === undefined ? 0 : lo;
    hi = hi === undefined ? 100 : hi;
    return Math.max(lo, Math.min(hi, n));
  }

  /* Sonda estática «¿hay algo colgado?»: el máximo material que el bando que
     mueve puede ganar en una captura simple con una sola recaptura. Barata y
     suficiente para medir la tasa de regalos en miles de jugadas. */
  function hangingGain(game) {
    var moves = game.moves({ verbose: true });
    var best = 0;
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      if (!m.captured) continue;
      var gain = VALUE[m.captured] || 0;
      try { game.move(m.san); } catch (e) { continue; }
      var replies = game.moves({ verbose: true }).filter(function (r) { return r.to === m.to; });
      if (replies.length) {
        var minRecapture = 99;
        replies.forEach(function (r) {
          minRecapture = Math.min(minRecapture, r.captured ? (VALUE[r.captured] || 0) : 0);
        });
        if (minRecapture < (VALUE[m.piece] || 0)) gain -= minRecapture;
        else gain = 0;
      }
      game.undo();
      if (gain > best) best = gain;
    }
    return best;
  }

  var OPENING_NAMES = [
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
    { prefix: 'd4', name: 'Peón de dama' }
  ];

  function openingName(moves) {
    var line = moves.join(' ');
    var best = '';
    var bestLen = 0;
    OPENING_NAMES.forEach(function (o) {
      if (line.indexOf(o.prefix) === 0 && o.prefix.length > bestLen) {
        best = o.name;
        bestLen = o.prefix.length;
      }
    });
    return best || 'Apertura irregular';
  }

  function buildSummary(labels, s, blunderPerGame, rating) {
    var style = (labels[0] || 'Jugador equilibrado').toLowerCase();
    var strength =
      s.tactics >= 65 ? 'su cálculo y sus golpes tácticos' :
      s.solidity >= 65 ? 'su solidez y su paciencia' :
      s.aggression >= 60 ? 'su iniciativa constante' : 'su juego equilibrado';
    var weakness =
      blunderPerGame >= 2.2 ? 'las piezas colgadas y el cálculo de dos jugadas' :
      s.endgame < 50 ? 'los finales: llega igualado y se le escapan' :
      s.opening < 55 ? 'la apertura: cambia de repertorio y sale sin plan' :
      'la conversión de ventajas pequeñas';
    return 'En tu rango (~' + Math.round(rating) + ' Elo) tu juego se apoya en ' + strength +
      ', con rasgos de ' + style + '. Tu mayor fuga de puntos está en ' + weakness + '.';
  }

  function analyzeGames(platform, username, displayName, ratings, games) {
    if (!games.length) throw new Error('No encontré partidas jugadas suficientes para analizar tu estilo.');

    var userMoves = 0, captures = 0, checks = 0, pawnStorms = 0, blunders = 0;
    var castled = 0, queenMoveSum = 0, queenMoves = 0, earlyQueenGames = 0;
    var totalPlies = 0, longGames = 0, wins = 0, draws = 0, losses = 0;
    var knightFirst = 0, bishopFirst = 0, ratingSum = 0, ratingCount = 0;

    var openingMap = new Map();
    var bookMap = new Map();

    games.forEach(function (g) {
      var chess = new ChessCtor();
      var history = [];
      try {
        chess.loadPgn(g.pgn);
        history = chess.history({ verbose: true });
      } catch (e) { return; }
      if (!history.length) return;
      if (g.result === 'win') wins += 1;
      else if (g.result === 'draw') draws += 1;
      else losses += 1;
      if (g.userRating) { ratingSum += g.userRating; ratingCount += 1; }
      totalPlies += history.length;
      if (history.length >= 60) longGames += 1;

      var replay = new ChessCtor();
      var sanLine = [];
      var didCastle = false;
      var firstMinor = null;
      var earlyQueenThisGame = false;
      var queenMovesThisGame = 0;
      var gameOpeningKey = null;

      history.forEach(function (m, ply) {
        try { replay.move(m.san); } catch (e) { return; }
        var isUser = m.color === g.color;
        sanLine.push(m.san);

        if (isUser) {
          userMoves += 1;
          if (m.captured) captures += 1;
          if (replay.isCheck()) checks += 1;
          if (m.piece === 'p') {
            var toRank = Number(m.to[1]);
            if ((g.color === 'w' && toRank >= 6) || (g.color === 'b' && toRank <= 3)) pawnStorms += 1;
          }
          if ((m.flags.indexOf('k') >= 0 || m.flags.indexOf('q') >= 0) && !didCastle) didCastle = true;
          if (m.piece === 'q') {
            queenMoves += 1;
            queenMovesThisGame += 1;
            queenMoveSum += Math.floor(ply / 2) + 1;
          }
          if ((m.piece === 'n' || m.piece === 'b') && !firstMinor) firstMinor = m.piece;
          if (m.piece === 'q' && ply <= 16) earlyQueenThisGame = true;
          if (hangingGain(replay) >= 3) blunders += 1;
        }

        if (isUser && sanLine.length <= 10) {
          var key = sanLine.slice(0, -1).join(' ');
          var prev = bookMap.get(key);
          bookMap.set(key, { next: m.san, count: (prev ? prev.count : 0) + 1 });
        }

        if (sanLine.length <= 8 && isUser) {
          var okey = sanLine.join(' ');
          gameOpeningKey = okey;
          var entry = openingMap.get(okey);
          if (entry) entry.count += 1;
          else openingMap.set(okey, {
            name: openingName(sanLine), san: okey, count: 1,
            wins: 0, draws: 0, losses: 0, color: g.color
          });
        }
      });

      if (didCastle) castled += 1;
      if (earlyQueenThisGame && queenMovesThisGame >= 2) earlyQueenGames += 1;
      if (firstMinor === 'n') knightFirst += 1;
      if (firstMinor === 'b') bishopFirst += 1;

      var deepest = gameOpeningKey ? openingMap.get(gameOpeningKey) : undefined;
      if (deepest) {
        if (g.result === 'win') deepest.wins += 1;
        else if (g.result === 'draw') deepest.draws += 1;
        else deepest.losses += 1;
      }
    });

    var gamesN = Math.max(1, games.length);
    var movesN = Math.max(1, userMoves);
    var captureRate = captures / movesN;
    var checkRate = checks / movesN;
    var stormRate = pawnStorms / movesN;
    var blunderRate = blunders / movesN;
    var castlingRate = castled / gamesN;
    var avgGameLength = totalPlies / gamesN;
    var endgameRate = longGames / gamesN;
    var earlyQueenRate = earlyQueenGames / gamesN;
    var knightFirstRate = knightFirst / Math.max(1, knightFirst + bishopFirst);
    var avgQueenMove = queenMoves ? queenMoveSum / queenMoves : 12;
    var blunderPerGame = blunders / gamesN;

    var rating = ratings.rapid !== undefined ? ratings.rapid :
      ratings.blitz !== undefined ? ratings.blitz :
      ratings.classical !== undefined ? ratings.classical :
      ratings.bullet !== undefined ? ratings.bullet :
      (ratingCount ? Math.round(ratingSum / ratingCount) : 1200);

    var scores = {
      aggression: Math.round(clamp(20 + captureRate * 190 + checkRate * 260 + stormRate * 420 + earlyQueenRate * 18)),
      tactics: Math.round(clamp(96 - blunderRate * 620 + checkRate * 90 + Math.min(captureRate, 0.2) * 60)),
      solidity: Math.round(clamp(45 - blunderRate * 520 + castlingRate * 48 - earlyQueenRate * 14)),
      opening: Math.round(clamp(24 + castlingRate * 40 + Math.min(gamesN, 30) * 0.7 + (1 - openingMap.size / Math.max(1, gamesN)) * 22)),
      endgame: Math.round(clamp(28 + endgameRate * 70 + (1 - blunderRate * 9) * 10)),
      risk: Math.round(clamp(12 + earlyQueenRate * 55 + stormRate * 300 + (knightFirstRate > 0.7 ? 14 : 0)))
    };

    var labels = [];
    if (scores.aggression >= 60) labels.push('Atacante de rey');
    if (scores.tactics >= 62) labels.push('Táctico');
    if (scores.solidity >= 62) labels.push('Sólido posicional');
    if (scores.endgame >= 62) labels.push('Especialista en finales');
    if (scores.risk >= 60) labels.push('Iniciativa y riesgo');
    if (scores.opening >= 62) labels.push('Repertorio consistente');
    if (!labels.length) labels.push('Jugador de equilibrio');

    var quirks = [];
    if (castlingRate < 0.55) quirks.push('Enroca tarde o se queda con el rey en el centro.');
    else if (castlingRate > 0.9) quirks.push('Casi siempre pone su rey a salvo: prioriza el enroque.');
    if (earlyQueenRate > 0.35) quirks.push('Saca la dama antes de la jugada 8 en el ' + Math.round(earlyQueenRate * 100) + '% de sus partidas.');
    if (knightFirstRate > 0.65) quirks.push('Desarrolla caballos antes que alfiles: le gusta el juego cerrado.');
    if (knightFirstRate < 0.35) quirks.push('Prefiere sacar alfiles primero: busca diagonales largas.');
    if (checkRate > 0.075) quirks.push('Busca jaques de forma instintiva, incluso sin ganancia clara.');
    if (stormRate > 0.055) quirks.push('Empuja peones hacia el rey rival: ataque directo, no preparación.');
    if (blunderRate > 0.075) quirks.push('Pierde material por piezas colgadas con frecuencia: su punto débil es el cálculo corto.');
    if (endgameRate > 0.55) quirks.push('Sus partidas suelen llegar al final: no le asusta la técnica.');
    if (draws / gamesN < 0.08) quirks.push('Casi nunca hace tablas: juega a ganar o perder, sin medias tintas.');
    if (quirks.length < 3) quirks.push('Mantiene un repertorio estable y repite las mismas ideas.');

    var openings = Array.from(openingMap.values())
      .filter(function (o) { return o.san.split(' ').length >= 2; })
      .sort(function (a, b) { return b.count - a.count; })
      .slice(0, 6);

    var book = Array.from(bookMap.entries())
      .map(function (pair) { return { line: pair[0], next: pair[1].next, count: pair[1].count }; })
      .sort(function (a, b) { return b.count - a.count; })
      .slice(0, 220);

    return {
      username: username,
      displayName: displayName || username,
      platform: platform,
      gamesAnalyzed: gamesN,
      ratings: ratings,
      rating: rating,
      scores: scores,
      labels: labels,
      summary: buildSummary(labels, scores, blunderPerGame, rating),
      quirks: quirks.slice(0, 4),
      blunderPerGame: Math.round(blunderPerGame * 10) / 10,
      accuracyApprox: Math.round(clamp(96 - blunderRate * 430, 35, 96)),
      avgGameLength: Math.round(avgGameLength),
      castlingRate: Math.round(castlingRate * 100),
      checkRate: Math.round(checkRate * 1000) / 10,
      captureRate: Math.round(captureRate * 1000) / 10,
      avgQueenMove: Math.round(avgQueenMove * 10) / 10,
      openings: openings,
      book: book,
      wins: wins, draws: draws, losses: losses,
      createdAt: Date.now(),
      source: 'live'
    };
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.profile = { analyzeGames: analyzeGames };
})(window);

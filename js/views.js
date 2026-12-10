/* Vistas de la aplicación, en JavaScript puro.
   Dashboard, clon, táctica, lecciones y progreso. Mismo HTML, clases CSS y
   comportamiento que las vistas React originales (incluido el delay de
   450 ms antes de la jugada del clon). */
(function (global) {
  'use strict';

  var B = global.Gambito.bits;
  var esc = B.escapeHtml;

  /* ---------------- Dashboard ---------------- */

  function buildPlan(p) {
    var plan = [];
    if (p.blunderPerGame >= 2 || p.scores.tactics < 62) {
      plan.push({
        tag: 'Punto débil nº1',
        title: 'Deja de regalar piezas',
        text: 'Detectamos ' + p.blunderPerGame + ' regalos de material por partida. Entrena colgadas, clavadas y jaques descubiertos con posiciones de tu rango.',
        view: 'tactics', cta: 'Entrenar táctica'
      });
    }
    if (p.scores.opening < 60) {
      plan.push({
        tag: 'Repertorio',
        title: 'Una apertura, un plan',
        text: 'Fija una línea principal y aprende su plan antes de memorizar variantes. Tu repartido actual: ' +
          (p.openings.slice(0, 3).map(function (o) { return o.name; }).join(' · ') || 'varias aperturas') + '.',
        view: 'lessons', cta: 'Ver lecciones'
      });
    }
    if (p.scores.endgame < 60) {
      plan.push({
        tag: 'Finales',
        title: 'Convierte los finales igualados',
        text: 'Tus partidas duran ' + p.avgGameLength + ' jugadas de media. Aprende rey activo, oposición y mates básicos.',
        view: 'lessons', cta: 'Técnica de finales'
      });
    }
    if (plan.length < 3) {
      plan.push({
        tag: 'Transferencia',
        title: 'Juega contra tu propio clon',
        text: 'El clon abre con tu repertorio, calcula a tu profundidad y falla a tu ritmo. Si le ganas, ya sabes corregir tu juego.',
        view: 'clone', cta: 'Jugar contra el clon'
      });
    }
    return plan.slice(0, 3);
  }

  function renderDashboard(container, profile, progress, actions) {
    var plan = buildPlan(profile);
    var winRate = Math.round((profile.wins / Math.max(1, profile.gamesAnalyzed)) * 100);
    var label = profile.platform === 'lichess' ? 'Lichess' : 'Chess.com';

    var html = '<div class="view dashboard">';
    html += '<div class="profile-head"><div>';
    html += '<p class="kicker">ADN de ajedrez · ' + esc(label) + '</p>';
    html += '<h1>' + esc(profile.displayName) +
      (profile.source === 'demo' ? '<span class="demo-tag"> demo</span>' : '') + '</h1>';
    html += '<div class="head-badges">' + B.badge(profile.rating + ' Elo', 'accent');
    profile.labels.forEach(function (l) { html += B.badge(esc(l)); });
    html += '</div></div>';
    html += '<div class="head-actions">' +
      '<button class="btn ghost" data-act="change-account">Cambiar cuenta</button>' +
      '<button class="btn primary" data-nav="clone">Jugar contra mi clon</button></div></div>';

    html += '<div class="dash-grid">';
    html += B.card(
      '<div class="card-title"><span>Perfil de estilo</span><span class="mono muted">' + profile.gamesAnalyzed + ' partidas</span></div>' +
      B.radar(profile.scores) +
      '<div class="radar-scores">' +
      B.scoreBar('Ataque', profile.scores.aggression) +
      B.scoreBar('Táctica', profile.scores.tactics) +
      B.scoreBar('Solidez', profile.scores.solidity) +
      '</div>', 'radar-card');

    html += '<div class="dash-right">';
    html += B.card(
      '<div class="card-title"><span>Lectura rápida</span>' + B.badge('estimación real', 'accent') + '</div>' +
      '<p class="summary-text">' + esc(profile.summary) + '</p>' +
      '<div class="quirk-list">' +
      profile.quirks.map(function (q) { return '<div class="quirk"><span class="quirk-dot"></span>' + esc(q) + '</div>'; }).join('') +
      '</div>', 'summary-card');
    html += '<div class="stat-grid">' +
      B.stat('Precisión aprox.', profile.accuracyApprox + '%', 'sin colgar piezas') +
      B.stat('Regalos / partida', profile.blunderPerGame, 'material ≥ 3') +
      B.stat('Enroca', profile.castlingRate + '%', 'de sus partidas') +
      B.stat('Duración media', '' + profile.avgGameLength, 'jugadas') +
      B.stat('Jaques', profile.checkRate + '%', 'de sus jugadas') +
      B.stat('Victorias', winRate + '%', profile.wins + 'V · ' + profile.draws + 'E · ' + profile.losses + 'D') +
      '</div>';
    html += '</div></div>';

    html += '<div class="two-col">';
    var openingsHtml;
    if (profile.openings.length) {
      openingsHtml = '<div class="openings">' + profile.openings.map(function (o) {
        var total = Math.max(1, o.wins + o.draws + o.losses);
        var score = (o.wins + o.draws * 0.5) / total;
        return '<div class="opening-row"><div class="opening-info"><strong>' + esc(o.name) + '</strong>' +
          '<span class="mono muted">' + (o.color === 'w' ? 'blancas' : 'negras') + ' · ' + esc(o.san) + ' · ' +
          o.count + (o.count === 1 ? ' vez' : ' veces') + '</span></div>' +
          '<div class="opening-bar"><div class="bar"><div class="bar-fill ' + B.barWidthClass(Math.max(6, score * 100)) + '"></div></div>' +
          '<span class="mono">' + Math.round(score * 100) + '%</span></div></div>';
      }).join('') + '</div>';
    } else {
      openingsHtml = '<p class="muted">Sin aperturas repetidas suficientes. Juega más partidas.</p>';
    }
    html += B.card(
      '<div class="card-title"><span>Tu repertorio real</span><span class="mono muted">primeras 8 jugadas</span></div>' +
      openingsHtml +
      '<button class="text-link" data-nav="lessons">Estudiar tu apertura →</button>');

    html += B.card(
      '<div class="card-title"><span>Tu plan</span><span class="mono muted">ordenado por puntos perdidos</span></div>' +
      '<div class="plan-list">' + plan.map(function (item, i) {
        return '<div class="plan-item"><span class="plan-index">' + String(i + 1).padStart(2, '0') + '</span><div>' +
          '<span class="plan-tag">' + esc(item.tag) + '</span><strong>' + esc(item.title) + '</strong>' +
          '<p>' + esc(item.text) + '</p>' +
          '<button class="text-link" data-nav="' + item.view + '">' + esc(item.cta) + ' →</button></div></div>';
      }).join('') + '</div>');
    html += '</div>';

    html += B.sectionHead('Hoy', 'Tu sesión de 20 minutos');
    function sessionCard(view, icon, title, sub) {
      return '<button class="session-card" data-nav="' + view + '"><span class="session-icon">' + icon + '</span>' +
        '<span><strong>' + esc(title) + '</strong><span>' + esc(sub) + '</span></span><span class="session-arrow">→</span></button>';
    }
    html += '<div class="session-grid">' +
      sessionCard('tactics', '♞', 'Táctica de tu rango', progress.tacticsSolved.length + ' resueltas · racha ' + progress.streak) +
      sessionCard('clone', '♛', '3 partidas contra tu clon', progress.cloneGames + ' jugadas · ' + progress.cloneWins + ' ganadas') +
      sessionCard('lessons', '♜', 'Una lección de estrategia', progress.lessonsDone.length + ' completadas') +
      '</div>';
    html += '</div>';

    container.innerHTML = html;
    container.querySelectorAll('[data-nav]').forEach(function (el) {
      el.addEventListener('click', function () { actions.onNavigate(el.getAttribute('data-nav')); });
    });
    container.querySelectorAll('[data-act="change-account"]').forEach(function (el) {
      el.addEventListener('click', function () { actions.onChangeAccount(); });
    });
  }

  /* ---------------- Clon ---------------- */

  function renderClone(container, profile, actions) {
    var storage = global.Gambito.storage;
    var game = new Chess();
    var userColor = 'w';
    var status = 'playing';
    var botNote = 'El clon está listo. Juega tu primera jugada.';
    var botThinking = false;
    var recorded = false;
    var botTimer = null;

    container.innerHTML =
      '<div class="view">' +
      B.sectionHead('Clon personal', 'Contra tu clon (' + profile.rating + ' Elo)',
        '<div class="row-actions">' +
        '<button class="btn ghost" data-act="new-w">Nueva con blancas</button>' +
        '<button class="btn ghost" data-act="new-b">Nueva con negras</button>' +
        '<button class="btn danger" data-act="resign" disabled>Rendirse</button></div>') +
      '<p class="view-intro">El clon juega con tu repertorio de apertura, calcula a la profundidad propia de tu Elo (' +
      profile.rating + ') y comete errores con la frecuencia que medimos en tus partidas (<strong>' +
      profile.blunderPerGame + '</strong> regalos por partida). Ganarle significa que ya sabes castigar tus propias manías.</p>' +
      '<div class="game-layout">' +
      '<div class="game-board-wrap">' +
      '<div class="player-bar"><span class="player-avatar bot">♞</span><div><strong>Tu clon — “' + esc(profile.displayName) + '”</strong>' +
      '<span>' + esc(profile.labels.join(' · ') || 'Estilo personal') + '</span></div><span data-role="status"></span></div>' +
      '<div data-role="board"></div>' +
      '<div class="player-bar"><span class="player-avatar you">♟</span><div><strong data-role="you"></strong>' +
      '<span>' + profile.rating + ' Elo · ' + profile.gamesAnalyzed + ' partidas analizadas</span></div></div>' +
      '</div>' +
      '<div class="game-side">' +
      B.card('<div class="card-title"><span>Qué piensa el clon</span><span data-role="bot-badge"></span></div>' +
        '<p class="bot-note" data-role="bot-note"></p>' +
        '<div class="mini-stats"><span>Ataque ' + profile.scores.aggression + '</span><span>Táctica ' + profile.scores.tactics +
        '</span><span>Solidez ' + profile.scores.solidity + '</span></div>') +
      B.card('<div class="card-title"><span>Partida</span><span class="mono muted" data-role="moves-count"></span></div>' +
        '<div class="move-list" data-role="move-list"></div>' +
        '<div data-role="game-result"></div>', 'moves-card') +
      B.card('<div class="card-title"><span>Tus manías que explotará</span></div>' +
        '<ul class="plain-list">' + profile.quirks.slice(0, 3).map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>') +
      '</div></div></div>';

    var boardEl = container.querySelector('[data-role="board"]');
    var noteEl = container.querySelector('[data-role="bot-note"]');
    var statusEl = container.querySelector('[data-role="status"]');
    var badgeEl = container.querySelector('[data-role="bot-badge"]');
    var movesEl = container.querySelector('[data-role="move-list"]');
    var countEl = container.querySelector('[data-role="moves-count"]');
    var resultEl = container.querySelector('[data-role="game-result"]');
    var youEl = container.querySelector('[data-role="you"]');
    var resignBtn = container.querySelector('[data-act="resign"]');

    var board = global.Gambito.board.createBoard(boardEl, {
      fen: game.fen(), orientation: userColor, interactive: true, onMove: handleMove
    });

    function lastMove() {
      var h = game.history({ verbose: true });
      if (!h.length) return null;
      var last = h[h.length - 1];
      return { from: last.from, to: last.to };
    }

    function statusText() {
      if (status === 'win') return '¡Victoria! Has batido a tu propio estilo.';
      if (status === 'loss') return 'Derrota contra tu clon.';
      if (status === 'draw') return 'Tablas contra tu clon.';
      return botThinking ? 'El clon está pensando…' : 'Tu turno';
    }

    function paint() {
      noteEl.textContent = botNote;
      statusEl.innerHTML = B.badge(esc(statusText()), status === 'win' ? 'warn' : 'accent');
      badgeEl.innerHTML = B.badge(botThinking ? 'pensando…' : 'en vivo');
      youEl.textContent = 'Tú (' + (userColor === 'w' ? 'blancas' : 'negras') + ')';
      countEl.textContent = game.history().length + ' jugadas';
      resignBtn.disabled = status !== 'playing';

      var hist = game.history();
      var pairs = [];
      hist.forEach(function (san, i) {
        if (i % 2 === 0) pairs.push({ n: i / 2 + 1, w: san, b: '' });
        else pairs[pairs.length - 1].b = san;
      });
      movesEl.innerHTML = pairs.length
        ? pairs.map(function (p) {
            return '<div class="move-row"><span class="move-n">' + p.n + '.</span>' +
              '<span class="move-san w">' + esc(p.w) + '</span><span class="move-san b">' + esc(p.b) + '</span></div>';
          }).join('')
        : '<p class="muted">Aún no hay jugadas. Mueve una pieza para empezar.</p>';
      movesEl.scrollTop = movesEl.scrollHeight;

      if (status !== 'playing') {
        resultEl.innerHTML = '<div class="game-result"><strong>' +
          (status === 'win' ? '🏆 Victoria' : status === 'draw' ? '🤝 Tablas' : '⚔️ Derrota') +
          '</strong><button class="btn primary" data-act="rematch">Revancha</button></div>';
        var rematch = resultEl.querySelector('[data-act="rematch"]');
        if (rematch) rematch.addEventListener('click', function () { newGame(userColor); });
      } else {
        resultEl.innerHTML = '';
      }

      board.update({
        fen: game.fen(),
        orientation: userColor,
        lastMove: lastMove(),
        interactive: status === 'playing' && !botThinking,
        onMove: handleMove
      });
    }

    function checkEnd() {
      if (!game.isGameOver()) return false;
      var result = 'draw';
      if (game.isCheckmate()) result = game.turn() === userColor ? 'loss' : 'win';
      status = result;
      if (!recorded) {
        recorded = true;
        storage.recordCloneGame(result);
        actions.onProgress();
      }
      return true;
    }

    function makeBotMove() {
      var move = null;
      try {
        move = global.Gambito.engine.chooseBotMove(profile, game.fen(), game.history());
      } catch (e) { move = null; }
      if (!move) { botThinking = false; paint(); return; }
      try {
        game.move(move.san);
        botNote = move.fromBook
          ? '📖 ' + move.comment
          : move.quality === 'error'
            ? '⚠️ ' + move.comment + ' Jugó ' + move.san + '.'
            : move.comment + ' Jugó ' + move.san + '.';
      } catch (e) {
        botNote = 'El clon no encontró jugada legal.';
      }
      botThinking = false;
      checkEnd();
      paint();
    }

    function handleMove(from, to, promotion) {
      if (status !== 'playing' || botThinking) return false;
      if (game.turn() !== userColor) return false;
      try {
        game.move({ from: from, to: to, promotion: promotion || 'q' });
      } catch (e) { return false; }
      botNote = 'Tu jugada está en el tablero. El clon piensa…';
      if (checkEnd()) { paint(); return true; }
      botThinking = true;
      botTimer = window.setTimeout(makeBotMove, 450);
      paint();
      return true;
    }

    function newGame(color) {
      if (botTimer) { clearTimeout(botTimer); botTimer = null; }
      game = new Chess();
      userColor = color;
      recorded = false;
      status = 'playing';
      botThinking = false;
      if (color === 'b') {
        botNote = 'Juegas con negras. El clon mueve primero con tu estilo…';
        botThinking = true;
        botTimer = window.setTimeout(makeBotMove, 500);
      } else {
        botNote = 'Partida nueva con blancas. El clon te espera.';
      }
      paint();
    }

    function resign() {
      if (status !== 'playing') return;
      status = 'loss';
      if (!recorded) {
        recorded = true;
        storage.recordCloneGame('loss');
        actions.onProgress();
      }
      botThinking = false;
      botNote = 'Te rendiste. El clon gana esta vez: estudia dónde te superó.';
      paint();
    }

    container.querySelector('[data-act="new-w"]').addEventListener('click', function () { newGame('w'); });
    container.querySelector('[data-act="new-b"]').addEventListener('click', function () { newGame('b'); });
    resignBtn.addEventListener('click', resign);

    paint();

    return {
      destroy: function () { if (botTimer) clearTimeout(botTimer); }
    };
  }

  /* ---------------- Táctica ---------------- */

  function renderTactics(container, profile, progress, actions) {
    var storage = global.Gambito.storage;
    var content = global.Gambito.content;
    var pool = content.tacticsForElo(profile.rating);
    if (!pool.length) {
      container.innerHTML = '<div class="view"><div class="empty"><h3>Sin ejercicios</h3>' +
        '<p>Tu rango no tiene tácticas asignadas todavía. Conecta una cuenta con más partidas.</p></div></div>';
      return null;
    }

    var index = 0;
    var state = 'playing';
    var feedback = null;
    var movesDone = 0;
    var game = new Chess(pool[0].fen);

    container.innerHTML =
      '<div class="view">' +
      '<div data-role="head"></div>' +
      '<p class="view-intro" data-role="prompt"></p>' +
      '<div class="game-layout"><div class="game-board-wrap"><div data-role="board"></div></div>' +
      '<div class="game-side">' +
      B.card('<div class="card-title"><span data-role="exercise"></span><span data-role="state-badge"></span></div>' +
        '<div data-role="feedback"></div>' +
        '<div class="row-actions"><button class="btn primary" data-act="next">Siguiente ejercicio</button>' +
        '<button class="btn ghost" data-act="give-up">Ver solución</button></div>') +
      B.card('<div class="card-title"><span>Por qué funciona en partidas reales</span></div>' +
        '<p class="card-text" data-role="why"></p><p class="card-text muted" data-role="real"></p>') +
      B.card('<div class="card-title"><span>Tu lista</span></div><div class="tactic-list" data-role="list"></div>') +
      '</div></div></div>';

    var boardEl = container.querySelector('[data-role="board"]');
    var board = global.Gambito.board.createBoard(boardEl, {
      fen: game.fen(), orientation: 'w', interactive: true, onMove: handleMove
    });

    function tactic() { return pool[index]; }

    function solvedCount() {
      return pool.filter(function (t) { return progress.tacticsSolved.indexOf(t.id) >= 0; }).length;
    }

    function paint() {
      var t = tactic();
      container.querySelector('[data-role="head"]').innerHTML =
        B.sectionHead(
          'Táctica · ' + (content.MOTIF_LABEL[t.motif] || t.motif) + ' · ' + t.minElo + '–' + t.maxElo + ' Elo',
          t.title,
          B.badge(solvedCount() + '/' + pool.length + ' de tu rango', 'accent'));
      container.querySelector('[data-role="prompt"]').textContent = t.prompt;
      container.querySelector('[data-role="exercise"]').textContent = 'Ejercicio ' + (index + 1) + ' de ' + pool.length;
      container.querySelector('[data-role="state-badge"]').innerHTML = B.badge(
        state === 'solved' ? 'Resuelto ✓' : state === 'failed' ? 'Fallado' : 'Jugando',
        state === 'solved' ? 'accent' : state === 'failed' ? 'warn' : 'neutral');
      var fb = container.querySelector('[data-role="feedback"]');
      fb.innerHTML = feedback ? '<p class="feedback">' + esc(feedback) + '</p>' : '';
      container.querySelector('[data-act="give-up"]').classList.toggle('hidden', state !== 'playing');
      container.querySelector('[data-role="why"]').textContent = t.why;
      container.querySelector('[data-role="real"]').innerHTML = '<strong>En tu rango:</strong> ' + esc(t.realGames);
      container.querySelector('[data-role="list"]').innerHTML = pool.map(function (x, i) {
        var mark = progress.tacticsSolved.indexOf(x.id) >= 0 ? ' ✓' :
          progress.tacticsFailed.indexOf(x.id) >= 0 ? ' ✗' : '';
        return '<button class="tactic-row' + (i === index ? ' active' : '') + '" data-idx="' + i + '">' +
          '<span>' + esc(x.title) + '</span><span class="mono muted">' +
          esc(content.MOTIF_LABEL[x.motif] || x.motif) + mark + '</span></button>';
      }).join('');
      container.querySelectorAll('[data-idx]').forEach(function (el) {
        el.addEventListener('click', function () {
          loadTactic(Number(el.getAttribute('data-idx')));
        });
      });
      board.update({ fen: game.fen(), interactive: state === 'playing', onMove: handleMove });
    }

    function loadTactic(i) {
      index = ((i % pool.length) + pool.length) % pool.length;
      game = new Chess(tactic().fen);
      feedback = null;
      state = 'playing';
      movesDone = 0;
      paint();
    }

    function handleMove(from, to, promotion) {
      if (state !== 'playing') return false;
      var t = tactic();
      var expected = t.solution[movesDone];
      var playedSan;
      try {
        playedSan = game.move({ from: from, to: to, promotion: promotion || 'q' }).san;
      } catch (e) { return false; }
      if (playedSan !== expected) {
        game.undo();
        feedback = '❌ Esa no es. Busca un ' +
          ((content.MOTIF_LABEL[t.motif] || 'golpe táctico').toLowerCase()) +
          '. Pista: ' + t.prompt;
        state = 'failed';
        storage.recordTactic(t.id, false);
        progress.tacticsSolved = storage.loadProgress().tacticsSolved;
        progress.tacticsFailed = storage.loadProgress().tacticsFailed;
        progress.streak = storage.loadProgress().streak;
        progress.bestStreak = storage.loadProgress().bestStreak;
        actions.onProgress();
        paint();
        return true;
      }
      var done = movesDone + 1;
      movesDone = done;
      if (done >= t.solution.length) {
        feedback = '✅ ¡Resuelto! ' + t.why;
        state = 'solved';
        storage.recordTactic(t.id, true);
        actions.onProgress();
        paint();
        return true;
      }
      var reply = t.solution[done];
      try {
        game.move(reply);
        movesDone = done + 1;
        feedback = 'Bien. El rival respondió ' + reply + '. Encuentra la siguiente jugada.';
        if (done + 1 >= t.solution.length) {
          feedback = '✅ ¡Resuelto! ' + t.why;
          state = 'solved';
          storage.recordTactic(t.id, true);
          actions.onProgress();
        }
      } catch (e) {
        feedback = 'Bien jugado: ' + playedSan + '. Sigue.';
      }
      paint();
      return true;
    }

    container.querySelector('[data-act="next"]').addEventListener('click', function () { loadTactic(index + 1); });
    container.querySelector('[data-act="give-up"]').addEventListener('click', function () {
      var t = tactic();
      state = 'failed';
      feedback = '💡 Solución: ' + t.solution.join(' ') + '. ' + t.why;
      storage.recordTactic(t.id, false);
      actions.onProgress();
      paint();
    });

    paint();
    return null;
  }

  /* ---------------- Lecciones ---------------- */

  function renderLessons(container, profile, progress, actions) {
    var storage = global.Gambito.storage;
    var content = global.Gambito.content;
    var lessons = content.lessonsForElo(profile.rating);
    if (!lessons.length) { container.innerHTML = '<div class="view"></div>'; return null; }

    var index = 0;
    var step = 0;

    function lesson() { return lessons[index]; }
    function fenAtStep() {
      var game = new Chess(lesson().fen);
      for (var i = 0; i < step; i++) {
        try { game.move(lesson().steps[i].san); } catch (e) { break; }
      }
      return game.fen();
    }

    container.innerHTML =
      '<div class="view">' +
      '<div data-role="head"></div>' +
      '<p class="view-intro" data-role="intro"></p>' +
      '<div class="game-layout"><div class="game-board-wrap"><div data-role="board"></div>' +
      '<div class="row-actions center">' +
      '<button class="btn ghost" data-act="reset">↺ Reiniciar</button>' +
      '<button class="btn ghost" data-act="back">← Atrás</button>' +
      '<button class="btn primary" data-act="next">Siguiente jugada →</button></div></div>' +
      '<div class="game-side">' +
      B.card('<div class="card-title"><span data-role="step-label"></span>' +
        '<div class="bar slim"><div class="bar-fill" data-role="step-bar"></div></div></div>' +
        '<div data-role="step-body"></div>') +
      B.card('<div class="card-title"><span>Todas las lecciones</span></div><div class="tactic-list" data-role="list"></div>') +
      '</div></div></div>';

    var board = global.Gambito.board.createBoard(container.querySelector('[data-role="board"]'), {
      fen: fenAtStep(), interactive: false
    });

    function paint() {
      var l = lesson();
      var done = progress.lessonsDone.indexOf(l.id) >= 0;
      var finished = step >= l.steps.length;
      container.querySelector('[data-role="head"]').innerHTML = B.sectionHead(
        l.category + ' · desde ' + l.minElo + ' Elo', l.title,
        B.badge(done ? 'Completada ✓' : 'En curso', done ? 'accent' : 'neutral'));
      container.querySelector('[data-role="intro"]').textContent = l.intro;
      container.querySelector('[data-role="step-label"]').textContent = 'Paso ' + step + ' de ' + l.steps.length;
      var bar = container.querySelector('[data-role="step-bar"]');
      bar.classList.remove.apply(bar.classList, Array.from(bar.classList).filter(function (c) { return c.indexOf('bar-fill-w') === 0; }));
      bar.classList.add(B.barWidthClass((step / l.steps.length) * 100));
      var current = step > 0 ? l.steps[step - 1] : null;
      var body = container.querySelector('[data-role="step-body"]');
      body.innerHTML = current
        ? '<p class="step-san">' + esc(current.san) + '</p><p class="card-text">' + esc(current.text) + '</p>'
        : '<p class="card-text">Pulsa “Empezar” y sigue la línea jugada a jugada. Cada paso trae la idea, no solo la jugada.</p>';
      if (finished) {
        body.innerHTML += '<div class="takeaway"><strong>Qué llevarte a tus partidas</strong><p>' + esc(l.takeaway) + '</p></div>';
      }
      container.querySelector('[data-role="list"]').innerHTML = lessons.map(function (x, i) {
        var mark = progress.lessonsDone.indexOf(x.id) >= 0 ? '✓' : x.minElo + '+';
        return '<button class="tactic-row' + (i === index ? ' active' : '') + '" data-idx="' + i + '">' +
          '<span>' + esc(x.category) + ' — ' + esc(x.title) + '</span><span class="mono muted">' + esc(mark) + '</span></button>';
      }).join('');
      container.querySelectorAll('[data-idx]').forEach(function (el) {
        el.addEventListener('click', function () {
          index = Number(el.getAttribute('data-idx'));
          step = 0;
          paint();
        });
      });
      var resetBtn = container.querySelector('[data-act="reset"]');
      var backBtn = container.querySelector('[data-act="back"]');
      var nextBtn = container.querySelector('[data-act="next"]');
      resetBtn.disabled = step === 0;
      backBtn.disabled = step === 0;
      nextBtn.disabled = finished;
      nextBtn.textContent = finished ? 'Lección terminada' : step === 0 ? 'Empezar' : 'Siguiente jugada →';
      board.update({ fen: fenAtStep(), interactive: false });
    }

    container.querySelector('[data-act="reset"]').addEventListener('click', function () { step = 0; paint(); });
    container.querySelector('[data-act="back"]').addEventListener('click', function () { step = Math.max(0, step - 1); paint(); });
    container.querySelector('[data-act="next"]').addEventListener('click', function () {
      var l = lesson();
      if (step >= l.steps.length) return;
      step += 1;
      if (step >= l.steps.length && progress.lessonsDone.indexOf(l.id) < 0) {
        storage.recordLesson(l.id);
        actions.onProgress();
      }
      paint();
    });

    paint();
    return null;
  }

  /* ---------------- Progreso ---------------- */

  function renderProgress(container, profile, progress) {
    var content = global.Gambito.content;
    function motifOf(id) {
      var found = null;
      content.TACTICS.forEach(function (t) { if (t.id === id) found = t; });
      return found;
    }
    function chips(ids, tone, emptyText) {
      if (!ids.length) return '<p class="muted">' + esc(emptyText) + '</p>';
      return '<div class="chip-cloud">' + ids.map(function (id) {
        var t = motifOf(id);
        return B.badge(esc(t ? (content.MOTIF_LABEL[t.motif] || t.motif) : id), tone);
      }).join('') + '</div>';
    }

    container.innerHTML =
      '<div class="view">' +
      B.sectionHead('Tu evolución', 'Progreso') +
      '<div class="stat-grid wide">' +
      B.stat('Tácticas resueltas', '' + progress.tacticsSolved.length, 'de por vida') +
      B.stat('Racha actual', '' + progress.streak, 'récord ' + progress.bestStreak) +
      B.stat('Lecciones hechas', '' + progress.lessonsDone.length, 'estrategia y finales') +
      B.stat('Vs tu clon', progress.cloneWins + 'V', progress.cloneDraws + 'E · ' + progress.cloneLosses + 'D') +
      '</div>' +
      '<div class="two-col">' +
      B.card('<div class="card-title"><span>Motivos dominados</span></div>' +
        chips(progress.tacticsSolved, 'accent', 'Resuelve tu primera táctica para ver aquí tus motivos dominados.') +
        '<div class="card-title gap-top-lg"><span>Pendientes de fijar</span></div>' +
        chips(progress.tacticsFailed, 'warn', 'Nada fallado todavía. Cuando falles un motivo, lo repetiremos hasta fijarlo.')) +
      B.card('<div class="card-title"><span>Tu ADN actual</span>' + B.badge(profile.rating + ' Elo') + '</div>' +
        '<p class="card-text">' + esc(profile.summary) + '</p>' +
        '<ul class="plain-list">' + profile.quirks.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>' +
        '<p class="muted">Precisión aprox. ' + profile.accuracyApprox + '% · ' + profile.blunderPerGame +
        ' regalos/partida · enroca el ' + profile.castlingRate + '% de las veces.</p>') +
      '</div></div>';
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.views = {
    renderDashboard: renderDashboard,
    renderClone: renderClone,
    renderTactics: renderTactics,
    renderLessons: renderLessons,
    renderProgress: renderProgress
  };
})(window);

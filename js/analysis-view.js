/* Vista «Análisis de partida» (estilo Lichess).
   - Importa: PGN pegado, archivo .pgn, enlace/ID de Lichess o una de tus
     últimas partidas de tu perfil (las descargadas de tu cuenta).
   - Analiza siempre con Stockfish 19 lite (js/engine/, en un Worker) a la
     profundidad elegida por el usuario (14..30, por defecto 18), aunque el
     PGN traiga [%eval] de Lichess: manda la profundidad seleccionada.
   - Muestra: barra de evaluación, tablero navegable, lista de jugadas con
     clasificación (Libro/Buena/Imprecisión/Error/Grave), gráfica de
     evaluación, precisión y CPL por jugador, mejor jugada y momento clave.
   - Guarda el análisis en la cuenta (últimos 12) para reabrirlo. */
(function (global) {
  'use strict';

  var B = global.Gambito.bits;
  var esc = B.escapeHtml;
  /* Solo http(s) en href: un PGN puede traer [Site "javascript:..."]
     y ese valor llega del fichero/la red, nunca de confianza. */
  function safeHttpUrl(u) {
    try {
      var url = new URL(String(u || ''));
      return (url.protocol === 'http:' || url.protocol === 'https:') ? url.href : null;
    } catch (e) { return null; }
  }
  var A = global.Gambito.analyze;
  var LABEL = A.LABELS;

  function fmtEval(cp) {
    if (cp === null || cp === undefined || isNaN(cp)) return '—';
    var v = cp / 100;
    if (Math.abs(cp) >= 90000) return (cp > 0 ? '+' : '−') + 'M';
    return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',');
  }
  function evalBarPct(cp) {
    // 50% en igualdad; sigmoide suave hasta saturar en ±600 cp.
    var x = cp / 100;
    var p = 50 + 50 * (2 / (1 + Math.exp(-0.9 * x)) - 1);
    return Math.max(2, Math.min(98, p));
  }
  function countsText(counts) {
    var order = ['brilliant', 'best', 'good', 'book', 'inaccuracy', 'mistake', 'blunder'];
    return order.filter(function (k) { return counts[k]; }).map(function (k) {
      return LABEL[k].icon + ' ' + counts[k];
    }).join(' · ') || '—';
  }

  function renderAnalysisView(container, profile, actions, opts) {
    opts = opts || {};
    var userId = (global.Gambito.accounts.currentUser() || { id: 'invitado' }).id;
    var saved = global.Gambito.accounts.data.loadAnalyses(userId);
    var userGames = global.Gambito.accounts.data.loadGames(userId);
    var abort = null;
    var destroyed = false;

    var result = opts.result || null;         // análisis ya calculado
    var ply = result ? result.totalPlies : 0; // posición actual (0..totalPlies)
    var currentPgn = '';                      // PGN en pantalla (para reanalizar)
    var analyzing = false;
    var statusMsg = '';
    var errorMsg = '';

    container.innerHTML =
      '<div class="view analysis-view">' +
      B.sectionHead('Análisis de partida', 'Analiza una partida como en Lichess') +
      '<p class="view-intro">Pega un PGN, sube un archivo <span class="mono">.pgn</span>, pega el enlace de una ' +
      'partida de Lichess o elige una de las tuyas. La analiza <strong>Stockfish 19 lite</strong> en tu navegador, ' +
      'a la profundidad que elijas abajo. Verás clasificación de jugadas, precisión y centipeones perdidos por jugador.</p>' +

      '<div class="card depth-bar"><div class="depth-bar-main">' +
      '<label>Profundidad de análisis</label>' +
      '<input type="range" min="14" max="30" step="1" value="18" data-role="depth-range" aria-label="Profundidad de análisis (14 a 30)">' +
      '<output data-role="depth-val">18</output>' +
      '<span class="mono muted">Stockfish 19 lite</span></div>' +
      '<p class="fineprint depth-hint" data-role="depth-hint"></p></div>' +

      '<div data-role="importer" hidden>' +
      B.card(
        '<div class="card-title"><span>Importar partida</span></div>' +
        '<div class="platform-tabs">' +
        '<button data-src="pgn" class="active">Pegar PGN</button>' +
        '<button data-src="lichess">Enlace de Lichess</button>' +
        '<button data-src="file">Archivo .pgn</button>' +
        '<button data-src="mine">De mi cuenta</button></div>' +
        '<div data-role="src-body"></div>' +
        '<div data-role="import-status"></div>'
      ) + '</div>' +

      '<div data-role="analysis" hidden>' +
        '<div class="game-layout">' +
          '<div class="game-board-wrap">' +
            '<div class="player-bar"><span class="player-avatar bot" data-role="top-avatar">♟</span>' +
            '<div><strong data-role="top-name"></strong><span data-role="top-sub"></span></div>' +
            '<span data-role="top-acc"></span></div>' +
            '<div class="analysis-board-row"><div class="eval-bar" data-role="eval-bar" title="Ventaja de las blancas"><div class="eval-bar-fill" data-role="eval-fill"></div><span class="eval-bar-val" data-role="eval-val"></span></div>' +
            '<div data-role="board" class="flex-grow"></div></div>' +
            '<div class="player-bar"><span class="player-avatar you" data-role="bottom-avatar">♟</span>' +
            '<div><strong data-role="bottom-name"></strong><span data-role="bottom-sub"></span></div>' +
            '<span data-role="bottom-acc"></span></div>' +
            '<div class="analysis-nav">' +
              '<button class="btn ghost small" data-act="start" title="Inicio">⏮</button>' +
              '<button class="btn ghost small" data-act="prev" title="Atrás">◀</button>' +
              '<button class="btn ghost small" data-act="next" title="Siguiente">▶</button>' +
              '<button class="btn ghost small" data-act="end" title="Final">⏭</button>' +
              '<span class="mono muted" data-role="ply-label"></span>' +
              '<button type="button" class="btn ghost small push-right" data-act="flip">Girar tablero</button>' +
            '</div>' +
            '<div class="card gap-top-md"><div class="card-title"><span>Evaluación</span><span class="mono muted" data-role="eval-head"></span></div>' +
            '<div data-role="chart"></div></div>' +
          '</div>' +
          '<div class="game-side">' +
            '<div data-role="result-card"></div>' +
            '<div data-role="move-detail"></div>' +
            '<div data-role="moves-card"></div>' +
            '<div data-role="key-card"></div>' +
            '<div data-role="actions-card"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div data-role="saved-wrap"></div>' +
      '</div>';

    var els = {};
    ['importer', 'src-body', 'import-status', 'analysis', 'top-avatar', 'top-name', 'top-sub', 'top-acc',
     'bottom-avatar', 'bottom-name', 'bottom-sub', 'bottom-acc', 'eval-fill', 'eval-val', 'board',
     'ply-label', 'chart', 'eval-head', 'result-card', 'move-detail', 'moves-card', 'key-card',
     'actions-card', 'saved-wrap', 'depth-range', 'depth-val', 'depth-hint'].forEach(function (k) {
      els[k] = container.querySelector('[data-role="' + k + '"]');
    });

    var orientation = 'w';
    var board = global.Gambito.board.createBoard(els.board, {
      fen: result ? result.positions[0] : new global.Chess().fen(), orientation: orientation, interactive: false
    });

    /* Profundidad elegida (14..30, defecto 18); se recuerda entre visitas
       y se guarda con cada análisis para reabrirlo tal cual. */
    var DEPTH_KEY = 'gambito.analysisDepth';
    var selectedDepth = (function () {
      try {
        var savedDepth = parseInt(global.localStorage.getItem(DEPTH_KEY), 10);
        return isNaN(savedDepth) ? A.DEFAULT_DEPTH : A.normalizeDepth(savedDepth);
      } catch (e) { return A.DEFAULT_DEPTH; }
    })();
    function depthHint(d) {
      if (d <= 15) return 'Rápido: tardas poco por jugada, pero el motor ve menos lejos.';
      if (d <= 20) return 'Equilibrio recomendado: análisis sólido sin esperar demasiado.';
      if (d <= 24) return 'Profundo: una partida larga puede tardar varios minutos. Puedes cancelar cuando quieras.';
      return 'Muy profundo: en el medio juego cada posición puede llevar minutos. Ármate de paciencia (o cancela).';
    }
    function paintDepth() {
      els['depth-range'].value = selectedDepth;
      els['depth-val'].textContent = selectedDepth;
      els['depth-hint'].textContent = depthHint(selectedDepth);
      var rb = container.querySelector('[data-act="reanalyze"]');
      if (rb) rb.textContent = 'Reanalizar a profundidad ' + selectedDepth;
    }
    els['depth-range'].addEventListener('input', function () {
      selectedDepth = A.normalizeDepth(els['depth-range'].value);
      paintDepth();
      try { global.localStorage.setItem(DEPTH_KEY, String(selectedDepth)); } catch (e) {}
    });
    paintDepth();

    /* ---------------- importador ---------------- */
    var srcMode = 'pgn';
    function paintImporter() {
      var body = els['src-body'];
      var html = '';
      if (srcMode === 'pgn') {
        html = '<textarea data-role="pgn" rows="7" class="pgn-textarea" placeholder=\'[Event "Partida"]&#10;[White "Tú"]&#10;[Black "Rival"]&#10;&#10;1. e4 e5 2. Nf3 Nc6 *\'></textarea>' +
          '<div class="row-actions gap-top-sm"><button type="button" class="btn primary" data-act="run-pgn">Analizar PGN</button>' +
          '<button class="btn ghost" data-act="run-demo">Analizar partida de ejemplo</button></div>';
      } else if (srcMode === 'lichess') {
        html = '<form data-role="lichess-form" class="connect-form"><input data-role="lichess-url" placeholder="https://lichess.org/AbCd1234 (o el ID de 8 caracteres)" aria-label="Enlace o ID de Lichess">' +
          '<button class="btn primary" data-role="lichess-go">Traer de Lichess</button></form>' +
          '<p class="fineprint">Se descarga solo el PGN: lo analiza Stockfish 19 lite en tu navegador, a la profundidad elegida arriba.</p>';
      } else if (srcMode === 'file') {
        html = '<input type="file" data-role="file" accept=".pgn,.txt,text/plain" class="file-input">' +
          '<p class="fineprint">El primer juego del archivo se analiza entero con Stockfish 19 lite a la profundidad elegida arriba; si trae [%eval], se ignoran.</p>';
      } else {
        if (userGames && userGames.length) {
          html = '<div class="tactic-list">' + userGames.slice(0, 12).map(function (g, i) {
            var who = g.color === 'w' ? (g.white || 'Tú') : (g.black || 'Tú');
            var opp = who;
            return '<button class="tactic-row" data-game="' + i + '"><span>' + esc((g.white || 'Blancas') + ' — ' + (g.black || 'Negras')) +
              '</span><span class="mono muted">' + esc(g.result || '') + ' · ' + esc(g.opponent || '') + '</span></button>';
          }).join('') + '</div>' +
            '<p class="fineprint">Partidas descargadas al conectar tu cuenta. Se analizarán con Stockfish 19 lite a la profundidad elegida arriba.</p>';
        } else {
          html = '<p class="muted">Todavía no hay partidas guardadas en esta cuenta. Conecta o cambia tu cuenta ' +
            'de Lichess/Chess.com en «Mi perfil» y vuelve: las últimas 45 aparecerán aquí.</p>';
        }
      }
      body.innerHTML = html;

      var pgnBtn = body.querySelector('[data-act="run-pgn"]');
      if (pgnBtn) pgnBtn.addEventListener('click', function () {
        runAnalysis(body.querySelector('[data-role="pgn"]').value);
      });
      var demoBtn = body.querySelector('[data-act="run-demo"]');
      if (demoBtn) demoBtn.addEventListener('click', function () { runAnalysis(DEMO_PGN); });
      var lf = body.querySelector('[data-role="lichess-form"]');
      if (lf) lf.addEventListener('submit', async function (e) {
        e.preventDefault();
        importStatus('Descargando de Lichess…', '');
        try {
          var pgn = await global.Gambito.api.fetchLichessGame(body.querySelector('[data-role="lichess-url"]').value);
          runAnalysis(pgn, true);
        } catch (err) {
          importStatus('', err instanceof Error ? err.message : 'Error al descargar de Lichess.');
        }
      });
      var fileEl = body.querySelector('[data-role="file"]');
      if (fileEl) fileEl.addEventListener('change', function () {
        var f = fileEl.files && fileEl.files[0];
        if (!f) return;
        if (f.size > 2 * 1024 * 1024) { importStatus('', 'El archivo supera 2 MB; pega solo el PGN de una partida.'); return; }
        var reader = new FileReader();
        reader.onload = function () { runAnalysis(String(reader.result || '')); };
        reader.onerror = function () { importStatus('', 'No pude leer el archivo.'); };
        reader.readAsText(f);
      });
      body.querySelectorAll('[data-game]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var g = userGames[Number(btn.getAttribute('data-game'))];
          if (g && g.pgn) runAnalysis(g.pgn);
        });
      });
    }

    container.querySelectorAll('[data-src]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        srcMode = btn.getAttribute('data-src');
        container.querySelectorAll('[data-src]').forEach(function (b) { b.classList.toggle('active', b === btn); });
        paintImporter();
      });
    });

    function importStatus(status, error, showCancel) {
      statusMsg = status || '';
      errorMsg = error || '';
      var html = '';
      if (statusMsg) {
        html += '<div class="status"><span class="spinner"></span><span>' + esc(statusMsg) + '</span>' +
          (showCancel ? '<button type="button" class="btn ghost small push-right" data-act="cancel-analysis">Cancelar</button>' : '') + '</div>';
      }
      if (errorMsg) html += '<p class="error">' + esc(errorMsg) + '</p>';
      els['import-status'].innerHTML = html;
      var cancelBtn = els['import-status'].querySelector('[data-act="cancel-analysis"]');
      if (cancelBtn) cancelBtn.addEventListener('click', function () { if (abort) abort.abort(); });
    }

    var DEMO_PGN = '[Event "Ejemplo rápido"]\n[White "Tú"]\n[Black "Rival"]\n[Result "1-0"]\n\n' +
      '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 8. Bb3 Ba7 9. Nbd2 Ne7 10. Nf1 Ng6 11. Ng3 c6 12. d4 Qc7 13. h3 Re8 *';

    async function runAnalysis(pgn, fromLichess) {
      if (analyzing) return;
      pgn = String(pgn || '').trim();
      if (!pgn) { importStatus('', 'Pega un PGN, sube un archivo o indica una partida.'); return; }
      currentPgn = pgn;
      analyzing = true;
      els['depth-range'].disabled = true;
      if (abort) abort.abort();
      abort = new AbortController();
      var signal = abort.signal;
      var depth = selectedDepth;
      importStatus('Cargando ' + A.ENGINE_NAME + ' y analizando a profundidad ' + depth + '…', '', true);
      try {
        result = await A.analyzePgn(pgn, {
          depth: depth,
          signal: signal,
          onProgress: function (done, total) {
            importStatus(A.ENGINE_NAME + ' · profundidad ' + depth + ': posición ' + done + ' de ' + total + '…', '', true);
          }
        });
        ply = 0;
        orientation = 'w';
        importStatus('Análisis listo: ' + result.totalPlies + ' jugadas con ' + A.ENGINE_NAME + ' (profundidad ' + result.depth + ').', '');
        saveCurrent(pgn);
        els.importer.hidden = true;
        els.analysis.hidden = false;
        paint();
        paintActions();
      } catch (err) {
        if (signal.aborted) { importStatus('', ''); }
        else importStatus('', err instanceof Error ? err.message : 'No pude analizar esa partida.');
      } finally {
        analyzing = false;
        els['depth-range'].disabled = false;
      }
    }

    function saveCurrent(pgn) {
      if (!result) return;
      var entry = {
        pgn: String(pgn || '').slice(0, 200000),
        at: Date.now(),
        white: result.headers.white || 'Blancas',
        black: result.headers.black || 'Negras',
        result: result.result,
        plies: result.totalPlies,
        whiteAcc: result.white.accuracy,
        blackAcc: result.black.accuracy,
        source: 'stockfish',
        depth: result.depth,
        engine: result.engineName
      };
      var list = global.Gambito.accounts.data.loadAnalyses(userId);
      list.unshift(entry);
      global.Gambito.accounts.data.saveAnalyses(userId, list.slice(0, 12));
      paintSaved();
    }

    function paintSaved() {
      var list = global.Gambito.accounts.data.loadAnalyses(userId);
      if (!list.length) { els['saved-wrap'].innerHTML = ''; return; }
      els['saved-wrap'].innerHTML =
        B.sectionHead('Tu historial', 'Análisis guardados en esta cuenta') +
        '<div class="tactic-list">' + list.map(function (e, i) {
          return '<button class="tactic-row" data-saved="' + i + '"><span>' + esc(e.white) + ' — ' + esc(e.black) +
            ' <span class="mono muted">(' + esc(e.result || '*') + ' · ' + e.plies + ' jugadas)</span></span>' +
            '<span class="mono muted">Prec. ' + e.whiteAcc + '% / ' + e.blackAcc + '% · ' + (e.source === 'stockfish' ? 'Stockfish 19 lite · prof. ' + (e.depth || '—') : (e.source === 'lichess' ? 'Lichess' : 'Local')) + '</span></button>';
        }).join('') + '</div>';
      els['saved-wrap'].querySelectorAll('[data-saved]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var e = list[Number(btn.getAttribute('data-saved'))];
          if (!e) return;
          if (e.depth) { selectedDepth = A.normalizeDepth(e.depth); paintDepth(); }
          runAnalysis(e.pgn);
        });
      });
    }

    /* ---------------- pintado del análisis ---------------- */
    function headerLine() {
      var h = result.headers;
      var parts = [];
      if (h.event) parts.push(h.event);
      if (h.date) parts.push(h.date);
      if (h.timeControl) parts.push(h.timeControl + '');
      return parts.join(' · ');
    }

    function paint() {
      if (!result) return;
      var h = result.headers;
      var whiteName = h.white || 'Blancas';
      var blackName = h.black || 'Negras';
      var whiteElo = h.whiteElo ? ' · ' + h.whiteElo + ' Elo' : '';
      var blackElo = h.blackElo ? ' · ' + h.blackElo + ' Elo' : '';
      var topIsWhite = orientation === 'b';

      els['top-name'].textContent = (topIsWhite ? whiteName : blackName);
      els['bottom-name'].textContent = (topIsWhite ? blackName : whiteName);
      els['top-sub'].textContent = (topIsWhite ? whiteName + whiteElo : blackName + blackElo);
      els['bottom-sub'].textContent = (topIsWhite ? blackName + blackElo : whiteName + whiteElo);
      els['top-avatar'].textContent = topIsWhite ? '♔' : '♚';
      els['bottom-avatar'].textContent = topIsWhite ? '♚' : '♔';
      els['top-acc'].innerHTML = B.badge('Precisión ' + (topIsWhite ? result.white.accuracy : result.black.accuracy) + '%', 'accent');
      els['bottom-acc'].innerHTML = B.badge('Precisión ' + (topIsWhite ? result.black.accuracy : result.white.accuracy) + '%');

      var cp = result.evals[ply];
      var pctW = evalBarPct(cp || 0);
      var hPct = orientation === 'w' ? pctW : 100 - pctW;
      var hStep = Math.max(0, Math.min(100, Math.round(hPct / 5) * 5));
      els['eval-fill'].className = 'eval-bar-fill eval-fill-h' + hStep + (orientation === 'w' ? ' eval-fill-w' : ' eval-fill-b');
      els['eval-val'].textContent = fmtEval(cp);

      var last = ply > 0 ? result.moves[ply - 1] : null;
      board.update({
        fen: result.positions[ply],
        orientation: orientation,
        interactive: false,
        lastMove: last ? { from: last.from, to: last.to } : null
      });

      var moveNo = ply === 0 ? 'Posición inicial' : Math.ceil(ply / 2) + (ply % 2 ? '.' : '…') + ' ' + result.moves[ply - 1].san;
      els['ply-label'].textContent = 'Jugada ' + ply + ' de ' + result.totalPlies + (last ? ' · ' + moveNo : '');
      els['eval-head'].textContent = headerLine() || (A.ENGINE_NAME + ' · profundidad ' + result.depth);

      paintChart();
      paintResultCard();
      paintMoveDetail();
      paintMovesCard();
      paintKeyCard();
      container.querySelector('[data-act="prev"]').disabled = ply === 0;
      container.querySelector('[data-act="next"]').disabled = ply >= result.totalPlies;
      container.querySelector('[data-act="start"]').disabled = ply === 0;
      container.querySelector('[data-act="end"]').disabled = ply >= result.totalPlies;
    }

    function paintChart() {
      var W = 520, H = 110, pad = 6;
      var n = result.evals.length;
      function x(i) { return pad + (i / Math.max(1, n - 1)) * (W - pad * 2); }
      function y(cp) {
        var c = Math.max(-600, Math.min(600, cp || 0));
        return H / 2 - (c / 600) * (H / 2 - pad);
      }
      var pts = result.evals.map(function (cp, i) { return x(i).toFixed(1) + ',' + y(cp).toFixed(1); }).join(' ');
      var area = 'M' + x(0) + ',' + (H / 2) + ' ' + result.evals.map(function (cp, i) { return 'L' + x(i).toFixed(1) + ' ' + y(cp).toFixed(1); }).join(' ') +
        ' L' + x(n - 1) + ',' + (H / 2) + ' Z';
      var marker = '<line x1="' + x(ply) + '" y1="2" x2="' + x(ply) + '" y2="' + (H - 2) + '" stroke="#e8b64c" stroke-width="2"/>' +
        '<circle cx="' + x(ply) + '" cy="' + y(result.evals[ply]) + '" r="4" fill="#e8b64c"/>';
      els.chart.innerHTML =
        '<svg viewBox="0 0 ' + W + ' ' + H + '" class="eval-chart" role="img" aria-label="Curva de evaluación">' +
        '<line x1="0" y1="' + (H / 2) + '" x2="' + W + '" y2="' + (H / 2) + '" stroke="#453a2b" stroke-width="1"/>' +
        '<path d="' + area + '" fill="rgba(232,182,76,0.18)"/>' +
        '<polyline points="' + pts + '" fill="none" stroke="#e8b64c" stroke-width="2"/>' +
        marker +
        '<text x="' + (W - 4) + '" y="14" fill="#b8a888" font-size="11" text-anchor="end">Blancas</text>' +
        '<text x="' + (W - 4) + '" y="' + (H - 6) + '" fill="#b8a888" font-size="11" text-anchor="end">Negras</text>' +
        '</svg>' +
        '<p class="muted axis-note">Eje vertical ±6,0 (saturado). Evaluaciones de ' + A.ENGINE_NAME + ' a profundidad ' + result.depth + '.</p>';
    }

    function sideRow(name, elo, side, color) {
      var label = color === 'w' ? 'Blancas' : 'Negras';
      return '<div class="opening-row"><div class="opening-info"><strong>' + esc(name) + ' <span class="muted">(' + label + (elo ? ' · ' + elo + ' Elo' : '') + ')</span></strong>' +
        '<span class="mono muted">Precisión ' + side.accuracy + '% · CPL medio ' + side.avgCpl + ' cp · ' + esc(countsText(side.counts)) + '</span></div></div>';
    }

    function paintResultCard() {
      var h = result.headers;
      els['result-card'].innerHTML = B.card(
        '<div class="card-title"><span>Resumen</span>' + B.badge(esc(result.result || '*'), 'accent') + '</div>' +
        sideRow(h.white || 'Blancas', h.whiteElo, result.white, 'w') +
        sideRow(h.black || 'Negras', h.blackElo, result.black, 'b') +
        '<p class="fineprint gap-top-sm">' +
        'Análisis con ' + A.ENGINE_NAME + ' a profundidad ' + result.depth + ', en tu navegador. Precisión y clasificación: caída de probabilidad de victoria entre la mejor jugada del motor y la jugada realizada.' +
        '</p>');
    }

    function paintMoveDetail() {
      if (ply === 0) {
        els['move-detail'].innerHTML = B.card(
          '<div class="card-title"><span>Jugada</span></div>' +
          '<p class="card-text">Posición inicial. Pulsa ▶ o elige cualquier jugada de la lista para ver su clasificación, la mejor jugada según el motor y la evaluación resultante.</p>');
        return;
      }
      var p = result.perPly[ply - 1];
      var lab = LABEL[p.label];
      var move = result.moves[ply - 1];
      var bestTxt = '';
      if (p.bestSan) {
        bestTxt = p.bestSan === p.san
          ? 'La jugada jugada era la mejor según ' + A.ENGINE_NAME + '.'
          : 'La mejor era <strong>' + esc(p.bestSan) + '</strong>.' +
            (p.pvSan && p.pvSan.length ? ' Línea principal: <span class="mono">' + esc(p.pvSan.slice(0, 8).join(' ')) + '</span>.' : '');
      }
      var desc = {
        brilliant: 'La mejor jugada y además sacrifica material: brillante.',
        best: 'Coincide con la mejor jugada del motor.',
        good: 'Buena jugada: apenas cede ventaja.',
        book: 'Jugada de teoría en la apertura: repetida en miles de partidas.',
        inaccuracy: 'Imprecisión: cede algo de ventaja sin necesidad.',
        mistake: 'Error: la posición empeora de forma clara.',
        blunder: 'Grave: pierde material o permite un golpe decisivo.'
      }[p.label] || '';
      els['move-detail'].innerHTML = B.card(
        '<div class="card-title"><span>' + esc(p.san) + '</span><span class="badge badge-' + lab.tone + '">' + lab.icon + ' ' + esc(lab.text) + '</span></div>' +
        '<p class="card-text">' + esc(desc) + '</p>' +
        '<div class="mini-stats"><span>Evaluación ' + fmtEval(p.evalAfter) + '</span>' +
        '<span>Prob. blancas ' + p.winAfter + '%</span>' +
        '<span>CPL ' + p.cpl + ' cp</span>' +
        '<span>Caída ' + p.drop + '%</span>' +
        '<span>Profundidad ' + (p.depthReached || result.depth) + '</span></div>' +
        (bestTxt ? '<p class="card-text gap-top-sm">' + bestTxt + '</p>' : '') +
        (move.captured ? '<p class="muted">Captura: ' + esc(move.san) + '.</p>' : ''));
    }

    function paintMovesCard() {
      var pairs = [];
      result.moves.forEach(function (m, i) {
        if (i % 2 === 0) pairs.push({ n: i / 2 + 1, w: m, b: null, wi: i, bi: -1 });
        else { pairs[pairs.length - 1].b = m; pairs[pairs.length - 1].bi = i; }
      });
      function cell(move, idx) {
        if (!move) return '<span></span>';
        var p = result.perPly[idx];
        var lab = LABEL[p.label];
        var active = ply === idx + 1 ? ' active' : '';
        return '<button class="move-cell' + active + '" data-ply="' + (idx + 1) + '">' +
          '<span>' + esc(move.san) + '</span>' +
          '<span class="move-badge badge-' + lab.tone + '" title="' + esc(lab.text) + '">' + lab.icon + '</span></button>';
      }
      els['moves-card'].innerHTML = B.card(
        '<div class="card-title"><span>Jugadas</span><span class="mono muted">' + esc(result.result || '*') + '</span></div>' +
        '<div class="move-list analysis-moves">' +
        pairs.map(function (pr) {
          return '<div class="move-row"><span class="move-n">' + pr.n + '.</span>' + cell(pr.w, pr.wi) + cell(pr.b, pr.bi) + '</div>';
        }).join('') +
        '</div>' +
        '<p class="fineprint">📖 libro · ✓ buena · ★ mejor · ?! imprecisión · ? error · ?? grave. Pulsa una jugada para saltar a ella.</p>');
      els['moves-card'].querySelectorAll('[data-ply]').forEach(function (btn) {
        btn.addEventListener('click', function () { ply = Number(btn.getAttribute('data-ply')); paint(); });
      });
      var list = els['moves-card'].querySelector('.move-list');
      if (list) list.scrollTop = Math.max(0, list.scrollHeight * (ply / Math.max(1, result.totalPlies)) - 80);
    }

    function paintKeyCard() {
      var worst = null;
      result.perPly.forEach(function (p) {
        if (!worst || p.cpl > worst.cpl) worst = p;
      });
      if (!worst || worst.cpl < 80) {
        els['key-card'].innerHTML = B.card(
          '<div class="card-title"><span>Momento clave</span></div>' +
          '<p class="card-text">Sin grandes errores: la partida se decidió por acumulación de pequeñas imprecisiones. ' +
          'Revisa los ?! de la lista.</p>');
        return;
      }
      var num = Math.floor(worst.ply / 2) + 1;
      var txt = worst.ply % 2 === 0 ? num + '. ' + worst.san : num + '… ' + worst.san;
      els['key-card'].innerHTML = B.card(
        '<div class="card-title"><span>Momento clave</span>' + B.badge('CPL ' + worst.cpl + ' cp', 'warn') + '</div>' +
        '<p class="card-text">La jugada que más cambió la partida fue <strong>' + esc(txt) + '</strong> ' +
        '(' + esc(LABEL[worst.label].text) + '), con ' + worst.cpl + ' cp perdidos' +
        (worst.bestSan ? '; la mejor era <strong>' + esc(worst.bestSan) + '</strong>' : '') + '.</p>' +
        '<button class="btn primary small" data-act="goto-key">Ir a ese momento</button>');
      var btn = els['key-card'].querySelector('[data-act="goto-key"]');
      if (btn) btn.addEventListener('click', function () { ply = worst.ply + 1; paint(); });
    }

    function paintActions() {
      els['actions-card'].innerHTML = B.card(
        '<div class="card-title"><span>Otras partidas</span></div>' +
        '<div class="row-actions"><button class="btn ghost" data-act="new-analysis">Analizar otra partida</button>' +
        (currentPgn ? '<button class="btn ghost" data-act="reanalyze">Reanalizar a profundidad ' + selectedDepth + '</button>' : '') +
        (result.headers.site
          ? '<a class="btn ghost" href="' + esc(safeHttpUrl(result.headers.site) || '#') + '" target="_blank" rel="noopener noreferrer">Ver en Lichess ↗</a>'
          : '') +
        '</div>');
      var b = els['actions-card'].querySelector('[data-act="new-analysis"]');
      if (b) b.addEventListener('click', function () {
        result = null;
        els.analysis.hidden = true;
        els.importer.hidden = false;
        paintImporter();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      var rb = els['actions-card'].querySelector('[data-act="reanalyze"]');
      if (rb) rb.addEventListener('click', function () { runAnalysis(currentPgn); });
    }

    /* navegación */
    container.querySelector('[data-act="start"]').addEventListener('click', function () { ply = 0; paint(); });
    container.querySelector('[data-act="prev"]').addEventListener('click', function () { ply = Math.max(0, ply - 1); paint(); });
    container.querySelector('[data-act="next"]').addEventListener('click', function () { ply = Math.min(result.totalPlies, ply + 1); paint(); });
    container.querySelector('[data-act="end"]').addEventListener('click', function () { ply = result.totalPlies; paint(); });
    container.querySelector('[data-act="flip"]').addEventListener('click', function () {
      orientation = orientation === 'w' ? 'b' : 'w';
      paint();
    });

    function onKey(e) {
      if (!result || els.analysis.hidden) return;
      if (e.key === 'ArrowRight') { ply = Math.min(result.totalPlies, ply + 1); paint(); }
      else if (e.key === 'ArrowLeft') { ply = Math.max(0, ply - 1); paint(); }
      else if (e.key === 'Home') { ply = 0; paint(); }
      else if (e.key === 'End') { ply = result.totalPlies; paint(); }
    }
    document.addEventListener('keydown', onKey);

    /* estado inicial */
    els.importer.hidden = !!result;
    els.analysis.hidden = !result;
    paintImporter();
    paintSaved();
    if (result) { paintActions(); paint(); }
    else paintActionsPlaceholder();

    function paintActionsPlaceholder() { els['actions-card'].innerHTML = ''; }

    return {
      destroy: function () {
        destroyed = true;
        if (abort) abort.abort();
        document.removeEventListener('keydown', onKey);
      }
    };
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.analysisView = { renderAnalysisView: renderAnalysisView };
})(window);

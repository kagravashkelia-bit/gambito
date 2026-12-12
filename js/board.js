/* Tablero de ajedrez en JavaScript puro.
   Clic para seleccionar y mover, arrastre con HTML5, casillas destino,
   última jugada, rey en jaque, coordenadas y selector de coronación.
   Misma interacción que Board.tsx; añade data-square a cada casilla. */
(function (global) {
  'use strict';

  var FILES = 'abcdefgh';
  /* Glifo relleno para ambos colores: el color (marfil/negro) y el contorno
     los pone CSS (.piece-w/.piece-b en styles.css), asi las piezas blancas
     no se lavan sobre las casillas claras y usan la misma fuente. */
  var GLYPH = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
  function glyphFor(color, type) { return GLYPH[type]; }

  function createBoard(container, opts) {
    var options = {
      fen: opts.fen,
      orientation: opts.orientation || 'w',
      onMove: opts.onMove || null,
      lastMove: opts.lastMove || null,
      interactive: opts.interactive !== false
    };
    var selected = null;
    var pendingPromotion = null;
    var dragging = null;
    var currentFen = options.fen;

    function makeChess(fen) {
      try { return new Chess(fen); } catch (e) { return new Chess(); }
    }

    function render() {
      var chess = makeChess(options.fen);
      var turn = chess.turn();
      var inCheck = false;
      try { inCheck = chess.isCheck(); } catch (e) { inCheck = false; }
      var kingSquare = null;
      if (inCheck) {
        var b = chess.board();
        for (var r = 0; r < 8 && !kingSquare; r++) {
          for (var f = 0; f < 8; f++) {
            var p = b[r][f];
            if (p && p.type === 'k' && p.color === turn) {
              kingSquare = FILES[f] + (8 - r);
              break;
            }
          }
        }
      }

      var targets = new Map();
      if (selected) {
        chess.moves({ verbose: true, square: selected }).forEach(function (m) {
          targets.set(m.to, !!m.captured);
        });
      }

      var orientation = options.orientation;
      var files = orientation === 'w' ? FILES.split('') : FILES.split('').reverse();
      var ranks = orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];

      var html = '<div class="board-shell"><div class="board board-' + orientation + '">';
      ranks.forEach(function (rank) {
        files.forEach(function (file) {
          var square = file + rank;
          var piece = chess.get(square);
          var dark = (FILES.indexOf(file) + rank) % 2 === 0;
          var classes = ['square', dark ? 'dark' : 'light'];
          if (selected === square) classes.push('selected');
          if (options.lastMove && (options.lastMove.from === square || options.lastMove.to === square)) classes.push('last');
          if (kingSquare === square) classes.push('check');
          var isCapture = targets.get(square);
          if (targets.has(square)) classes.push(isCapture ? 'target-capture' : 'target');
          var label = square + (piece ? ' ' + (piece.color === 'w' ? 'blancas' : 'negras') + ' ' + piece.type : '');
          html += '<div class="' + classes.join(' ') + '" data-square="' + square + '" role="button" tabindex="-1" aria-label="' + label + '">';
          if (file === files[0]) html += '<span class="coord coord-rank">' + rank + '</span>';
          if (rank === (orientation === 'w' ? 1 : 8)) html += '<span class="coord coord-file">' + file + '</span>';
          if (piece) {
            html += '<span class="piece piece-' + piece.color + '" data-piece="' + piece.color + piece.type + '"' +
              (options.interactive && piece.color === turn ? ' draggable="true"' : '') + '>' + glyphFor(piece.color, piece.type) + '</span>';
          }
          if (targets.has(square) && !isCapture) html += '<span class="dot"></span>';
          html += '</div>';
        });
      });

      if (pendingPromotion) {
        html += '<div class="promo-overlay" data-promo-overlay="1"><div class="promo-card"><p>Elige pieza</p><div class="promo-options">';
        ['q', 'r', 'b', 'n'].forEach(function (p) {
          html += '<button data-promo="' + p + '"><span class="piece piece-' + turn + '">' + glyphFor(turn, p) + '</span></button>';
        });
        html += '</div></div></div>';
      }
      html += '</div></div>';
      container.innerHTML = html;
      wire(chess, turn, targets);
    }

    function attempt(from, to) {
      if (!options.interactive || !options.onMove) return;
      var chess = makeChess(options.fen);
      var opts = chess.moves({ verbose: true, square: from }).filter(function (m) { return m.to === to; });
      if (!opts.length) return;
      if (opts.some(function (m) { return !!m.promotion; })) {
        pendingPromotion = { from: from, to: to };
        render();
        return;
      }
      var res = options.onMove(from, to);
      if (res !== false) selected = null;
      render();
    }

    function handleClick(square, chess, turn, targets) {
      if (!options.interactive) return;
      var piece = chess.get(square);
      if (selected && targets.has(square)) {
        attempt(selected, square);
        return;
      }
      if (piece && piece.color === turn) {
        selected = square === selected ? null : square;
        render();
        return;
      }
      selected = null;
      render();
    }

    function wire(chess, turn, targets) {
      var squares = container.querySelectorAll('.square');
      squares.forEach(function (el) {
        var square = el.getAttribute('data-square');
        el.addEventListener('click', function () { handleClick(square, chess, turn, targets); });
        el.addEventListener('dragover', function (e) { if (targets.has(square)) e.preventDefault(); });
        el.addEventListener('drop', function (e) {
          e.preventDefault();
          if (dragging) attempt(dragging, square);
          dragging = null;
        });
        var pieceEl = el.querySelector('.piece');
        if (pieceEl && options.interactive) {
          pieceEl.addEventListener('dragstart', function () {
            var piece = chess.get(square);
            if (!piece || piece.color !== turn) return;
            dragging = square;
            selected = square;
            // Sin re-render completo: recrear el DOM cancelaría el arrastre.
            squares.forEach(function (s) { s.classList.remove('selected', 'target', 'target-capture'); });
            el.classList.add('selected');
            chess.moves({ verbose: true, square: square }).forEach(function (m) {
              var tEl = container.querySelector('[data-square="' + m.to + '"]');
              if (!tEl) return;
              tEl.classList.add(m.captured ? 'target-capture' : 'target');
              if (!m.captured && !tEl.querySelector('.dot')) {
                var dot = document.createElement('span');
                dot.className = 'dot';
                tEl.appendChild(dot);
              }
            });
            if (e.dataTransfer) { try { e.dataTransfer.effectAllowed = 'move'; } catch (err) {} }
          });
          pieceEl.addEventListener('dragend', function () {
            dragging = null;
            render();
          });
        }
      });

      var overlay = container.querySelector('[data-promo-overlay]');
      if (overlay) {
        overlay.addEventListener('click', function () {
          pendingPromotion = null;
          render();
        });
        var card = overlay.querySelector('.promo-card');
        if (card) card.addEventListener('click', function (e) { e.stopPropagation(); });
        overlay.querySelectorAll('[data-promo]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var p = btn.getAttribute('data-promo');
            var pending = pendingPromotion;
            pendingPromotion = null;
            if (pending && options.onMove) options.onMove(pending.from, pending.to, p);
            selected = null;
            render();
          });
        });
      }
    }

    render();

    return {
      update: function (next) {
        var fenChanged = next.fen !== undefined && next.fen !== currentFen;
        if (next.fen !== undefined) { options.fen = next.fen; currentFen = next.fen; }
        if (next.orientation !== undefined) options.orientation = next.orientation;
        if (next.onMove !== undefined) options.onMove = next.onMove;
        if (next.lastMove !== undefined) options.lastMove = next.lastMove;
        if (next.interactive !== undefined) options.interactive = next.interactive;
        if (fenChanged) { selected = null; pendingPromotion = null; }
        render();
      },
      render: render
    };
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.board = { createBoard: createBoard };
})(window);

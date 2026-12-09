/* Motor de ajedrez en JavaScript puro.
   API compatible con la que usaba Gambito: new Chess(fen), fen(), load(),
   loadPgn(), turn(), board(), get(), moves({verbose, square}), move(), undo(),
   history(), isCheck(), isCheckmate(), isStalemate(), isDraw(), isGameOver().
   Move() lanza un error si la jugada es ilegal, como en la librería anterior. */
(function (global) {
  'use strict';

  var FILES = 'abcdefgh';
  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  // Órdenes de offsets como PIECE_OFFSETS de chess.js (0x88, a8→h1).
  // En su tablero 0x88, +16 = una fila hacia ABAJO (hacia rango 1); aquí
  // r=0 es la fila de abajo con dr>0 hacia arriba, así que dr de chess.js
  // se invierte (dr_mío = -dr_suyo) — verificado contra moves() reales.
  // Órdenes de offsets: los MISMOS para ambos colores (como PIECE_OFFSETS
  // de chess.js). En ejes [df, dr] con dr>0 hacia arriba en rank:
  //   n: [-18,-33,-31,-14,18,33,31,14] -> [[-2,1],[-1,2],[1,2],[2,1],[-1,-2],[-2,-1],[2,-1],[1,-2]]
  //   b: [-17,-15,17,15] -> [[-1,1],[1,1],[1,-1],[-1,-1]]
  //   r: [-16,1,16,-1]   -> [[0,1],[1,0],[0,-1],[-1,0]]
  //   q/k: [-17,-16,-15,1,17,16,15,-1]
  //        -> [[-1,1],[0,1],[1,1],[1,0],[-1,-1],[0,-1],[1,-1],[-1,0]]
  // La única asimetría real es la captura de peón negro (ver _pseudoMoves).
  var KNIGHT_JUMPS = [[-2, 1], [-1, 2], [1, 2], [2, 1], [-1, -2], [-2, -1], [2, -1], [1, -2]];
  var KING_STEPS = [[-1, 1], [0, 1], [1, 1], [1, 0], [-1, -1], [0, -1], [1, -1], [-1, 0]];
  var QUEEN_DIRS = [[-1, 1], [0, 1], [1, 1], [1, 0], [-1, -1], [0, -1], [1, -1], [-1, 0]];
  var DIAGONALS = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  var LINES = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  var SAN_LETTER = { n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' };

  function sq(file, rank) { return rank * 8 + file; }
  function fileOf(s) { return s % 8; }
  function rankOf(s) { return Math.floor(s / 8); }
  function sqName(s) { return FILES[fileOf(s)] + (rankOf(s) + 1); }
  function parseSq(name) {
    if (typeof name !== 'string' || name.length !== 2) return -1;
    var f = FILES.indexOf(name[0]);
    var r = name.charCodeAt(1) - 49; // '1' -> 0
    return f >= 0 && r >= 0 && r < 8 ? sq(f, r) : -1;
  }
  function opposite(color) { return color === 'w' ? 'b' : 'w'; }

  function Chess(fen) {
    this._history = [];       // jugadas públicas aplicadas (objetos verbose)
    this._stack = [];         // snapshots para deshacer (también de jugadas especulativas)
    this._repetitions = {};   // clave de posición -> veces vista
    this._resetBoard();
    if (fen) this.load(fen);
    else this._notePosition();
  }

  Chess.prototype._resetBoard = function () {
    this._board = new Array(64).fill(null);
    var back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (var f = 0; f < 8; f++) {
      this._board[sq(f, 0)] = { type: back[f], color: 'w' };
      this._board[sq(f, 1)] = { type: 'p', color: 'w' };
      this._board[sq(f, 6)] = { type: 'p', color: 'b' };
      this._board[sq(f, 7)] = { type: back[f], color: 'b' };
    }
    this._turn = 'w';
    this._castling = { K: true, Q: true, k: true, q: true };
    this._ep = -1;
    this._halfmove = 0;
    this._fullmove = 1;
  };

  Chess.prototype.load = function (fen) {
    if (typeof fen !== 'string') throw new Error('FEN inválido: se esperaba una cadena.');
    var parts = fen.trim().split(/\s+/);
    if (parts.length < 2) throw new Error('FEN inválido: faltan campos.');
    var rows = parts[0].split('/');
    if (rows.length !== 8) throw new Error('FEN inválido: debe tener 8 filas.');
    this._resetBoard();
    this._board.fill(null); // load() parte de un tablero vacío, no del inicial
    this._castling = { K: false, Q: false, k: false, q: false };
    var kings = { w: 0, b: 0 };
    for (var i = 0; i < 8; i++) {
      var rank = 7 - i;
      var file = 0;
      var row = rows[i];
      for (var j = 0; j < row.length; j++) {
        var ch = row[j];
        if (ch >= '1' && ch <= '8') { file += Number(ch); continue; }
        var type = ch.toLowerCase();
        if ('pnbrqk'.indexOf(type) < 0) throw new Error('FEN inválido: pieza desconocida "' + ch + '".');
        if (file > 7) throw new Error('FEN inválido: fila demasiado ancha.');
        var color = ch === type ? 'b' : 'w';
        this._board[sq(file, rank)] = { type: type, color: color };
        if (type === 'k') kings[color]++;
        file++;
      }
      if (file !== 8) throw new Error('FEN inválido: la fila ' + (8 - i) + ' no suma 8 casillas.');
    }
    if (kings.w !== 1 || kings.b !== 1) throw new Error('FEN inválido: debe haber exactamente un rey por bando.');
    if (parts[1] !== 'w' && parts[1] !== 'b') throw new Error('FEN inválido: el turno debe ser "w" o "b".');
    this._turn = parts[1];
    var cast = parts[2] || '-';
    if (cast !== '-') {
      for (var c = 0; c < cast.length; c++) {
        if ('KQkq'.indexOf(cast[c]) < 0) throw new Error('FEN inválido: enroque desconocido.');
        this._castling[cast[c]] = true;
      }
    }
    var ep = parts[3] || '-';
    this._ep = ep === '-' ? -1 : parseSq(ep);
    if (ep !== '-' && this._ep < 0) throw new Error('FEN inválido: casilla de captura al paso desconocida.');
    this._halfmove = parts[4] ? parseInt(parts[4], 10) || 0 : 0;
    this._fullmove = parts[5] ? parseInt(parts[5], 10) || 1 : 1;
    this._history = [];
    this._stack = [];
    this._repetitions = {};
    this._notePosition();
  };

  Chess.prototype.fen = function () {
    var out = [];
    for (var rank = 7; rank >= 0; rank--) {
      var row = '';
      var empty = 0;
      for (var file = 0; file < 8; file++) {
        var p = this._board[sq(file, rank)];
        if (!p) { empty++; continue; }
        if (empty) { row += empty; empty = 0; }
        row += p.color === 'w' ? p.type.toUpperCase() : p.type;
      }
      if (empty) row += empty;
      out.push(row);
    }
    var cast = '';
    if (this._castling.K) cast += 'K';
    if (this._castling.Q) cast += 'Q';
    if (this._castling.k) cast += 'k';
    if (this._castling.q) cast += 'q';
    return out.join('/') + ' ' + this._turn + ' ' + (cast || '-') + ' ' +
      (this._ep >= 0 ? sqName(this._ep) : '-') + ' ' + this._halfmove + ' ' + this._fullmove;
  };

  Chess.prototype.turn = function () { return this._turn; };

  Chess.prototype.board = function () {
    var out = [];
    for (var rank = 7; rank >= 0; rank--) {
      var row = [];
      for (var file = 0; file < 8; file++) {
        var p = this._board[sq(file, rank)];
        row.push(p ? { square: sqName(sq(file, rank)), type: p.type, color: p.color } : null);
      }
      out.push(row);
    }
    return out;
  };

  Chess.prototype.get = function (square) {
    var s = parseSq(square);
    if (s < 0) return undefined;
    var p = this._board[s];
    return p ? { square: square, type: p.type, color: p.color } : undefined;
  };

  Chess.prototype._positionKey = function () {
    var key = '';
    for (var i = 0; i < 64; i++) {
      var p = this._board[i];
      key += p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '.';
    }
    var cast = (this._castling.K ? 'K' : '') + (this._castling.Q ? 'Q' : '') +
      (this._castling.k ? 'k' : '') + (this._castling.q ? 'q' : '');
    return key + this._turn + (cast || '-') + (this._ep >= 0 ? sqName(this._ep) : '-');
  };

  Chess.prototype._notePosition = function () {
    var key = this._positionKey();
    this._repetitions[key] = (this._repetitions[key] || 0) + 1;
  };

  Chess.prototype._isAttacked = function (target, byColor) {
    var tf = fileOf(target), tr = rankOf(target);
    var board = this._board;
    function at(f, r) { return f >= 0 && f < 8 && r >= 0 && r < 8 ? board[sq(f, r)] : null; }
    // Peones: un peón blanco ataca desde una fila por debajo; uno negro, desde arriba.
    var pawnRank = byColor === 'w' ? tr - 1 : tr + 1;
    var dirs = [-1, 1];
    for (var d = 0; d < 2; d++) {
      var p = at(tf + dirs[d], pawnRank);
      if (p && p.type === 'p' && p.color === byColor) return true;
    }
    for (var i = 0; i < KNIGHT_JUMPS.length; i++) {
      var n = at(tf + KNIGHT_JUMPS[i][0], tr + KNIGHT_JUMPS[i][1]);
      if (n && n.type === 'n' && n.color === byColor) return true;
    }
    for (var k = 0; k < KING_STEPS.length; k++) {
      var kg = at(tf + KING_STEPS[k][0], tr + KING_STEPS[k][1]);
      if (kg && kg.type === 'k' && kg.color === byColor) return true;
    }
    function ray(dirsArr, types) {
      for (var i = 0; i < dirsArr.length; i++) {
        var f = tf + dirsArr[i][0], r = tr + dirsArr[i][1];
        while (f >= 0 && f < 8 && r >= 0 && r < 8) {
          var piece = board[sq(f, r)];
          if (piece) {
            if (piece.color === byColor && types.indexOf(piece.type) >= 0) return true;
            break;
          }
          f += dirsArr[i][0]; r += dirsArr[i][1];
        }
      }
      return false;
    }
    return ray(DIAGONALS, 'bq') || ray(LINES, 'rq');
  };

  Chess.prototype._kingSquare = function (color) {
    for (var i = 0; i < 64; i++) {
      var p = this._board[i];
      if (p && p.type === 'k' && p.color === color) return i;
    }
    return -1;
  };

  Chess.prototype.isCheck = function () {
    return this._isAttacked(this._kingSquare(this._turn), opposite(this._turn));
  };

  Chess.prototype._pseudoMoves = function () {
    var moves = [];
    var color = this._turn;
    var enemy = opposite(color);
    var board = this._board;
    function inside(f, r) { return f >= 0 && f < 8 && r >= 0 && r < 8; }
    function add(from, to, piece, captured, flags, promotion) {
      moves.push({
        from: from, to: to, piece: piece, color: color,
        captured: captured || undefined, promotion: promotion || undefined,
        flags: flags || 'n'
      });
    }
    // Orden de generación idéntico a chess.js: escaneo 0x88 de a8 a h1
    // (rango 8→1, archivo a→h) y offsets PIECE_OFFSETS en ese orden.
    // Esto hace que los empates exactos en la búsqueda del clon (mismo
    // score, distinto ruido aleatorio) caigan del mismo lado que antes.
    for (var scan = 0; scan < 64; scan++) {
      var from = sq(scan % 8, 7 - Math.floor(scan / 8));
      var piece = board[from];
      if (!piece || piece.color !== color) continue;
      var f = fileOf(from), r = rankOf(from);
      var i, nf, nr, target;
      if (piece.type === 'p') {
        var dir = color === 'w' ? 1 : -1;
        var startRank = color === 'w' ? 1 : 6;
        var promoRank = color === 'w' ? 7 : 0;
        nr = r + dir;
        if (inside(f, nr) && !board[sq(f, nr)]) {
          if (nr === promoRank) {
            var promos = ['n', 'b', 'r', 'q'];
            for (i = 0; i < promos.length; i++) add(from, sq(f, nr), 'p', null, 'np', promos[i]);
          } else {
            add(from, sq(f, nr), 'p', null, 'n');
            if (r === startRank && !board[sq(f, r + 2 * dir)]) add(from, sq(f, r + 2 * dir), 'p', null, 'b');
          }
        }
        var capFiles = color === 'w' ? [f - 1, f + 1] : [f + 1, f - 1]; // PAWN_OFFSETS b:[16,32,17,15]
        for (i = 0; i < 2; i++) {
          nf = capFiles[i];
          if (!inside(nf, nr)) continue;
          target = board[sq(nf, nr)];
          if (target && target.color === enemy) {
            if (nr === promoRank) {
              var promos2 = ['n', 'b', 'r', 'q'];
              for (var j = 0; j < promos2.length; j++) add(from, sq(nf, nr), 'p', target.type, 'cp', promos2[j]);
            } else add(from, sq(nf, nr), 'p', target.type, 'c');
          } else if (sq(nf, nr) === this._ep) {
            add(from, sq(nf, nr), 'p', 'p', 'e');
          }
        }
      } else if (piece.type === 'n' || piece.type === 'k') {
        var jumps = piece.type === 'n' ? KNIGHT_JUMPS : KING_STEPS;
        for (i = 0; i < jumps.length; i++) {
          nf = f + jumps[i][0]; nr = r + jumps[i][1];
          if (!inside(nf, nr)) continue;
          target = board[sq(nf, nr)];
          if (!target) add(from, sq(nf, nr), piece.type, null, 'n');
          else if (target.color === enemy) add(from, sq(nf, nr), piece.type, target.type, 'c');
        }
      } else {
        // REYNOSA/ALFIL/TORRE: intercalado chess.js. Para la dama, orden
        // PIECE_OFFSETS [-17,-16,-15,1,17,16,15,-1] en ejes [df,dr] (dr>0
        // arriba): [[-1,1],[0,1],[1,1],[1,0],[-1,-1],[0,-1],[1,-1],[-1,0]].
        var dirs = piece.type === 'b' ? DIAGONALS : piece.type === 'r' ? LINES :
          QUEEN_DIRS;
        for (i = 0; i < dirs.length; i++) {
          nf = f + dirs[i][0]; nr = r + dirs[i][1];
          while (inside(nf, nr)) {
            target = board[sq(nf, nr)];
            if (!target) add(from, sq(nf, nr), piece.type, null, 'n');
            else {
              if (target.color === enemy) add(from, sq(nf, nr), piece.type, target.type, 'c');
              break;
            }
            nf += dirs[i][0]; nr += dirs[i][1];
          }
        }
      }
    }
    // El enroque se añade AL FINAL de la generación (como chess.js):
    // primero rey-corto y luego rey-largo si el rey está en su casa.
    var kingHome = color === 'w' ? 0 : 7;
    var kingSq = sq(4, kingHome);
    var kingPiece = board[kingSq];
    if (kingPiece && kingPiece.type === 'k' && kingPiece.color === color) {
      var selfC = this;
      function safeC(s) { return !selfC._isAttacked(s, enemy); }
      var ksRight = color === 'w' ? 'K' : 'k';
      var qsRight = color === 'w' ? 'Q' : 'q';
      if (this._castling[ksRight] && !board[sq(5, kingHome)] && !board[sq(6, kingHome)] &&
          safeC(sq(4, kingHome)) && safeC(sq(5, kingHome)) && safeC(sq(6, kingHome))) {
        add(kingSq, sq(6, kingHome), 'k', null, 'k');
      }
      if (this._castling[qsRight] && !board[sq(3, kingHome)] && !board[sq(2, kingHome)] && !board[sq(1, kingHome)] &&
          safeC(sq(4, kingHome)) && safeC(sq(3, kingHome)) && safeC(sq(2, kingHome))) {
        add(kingSq, sq(2, kingHome), 'k', null, 'q');
      }
    }
    return moves;
  };

  Chess.prototype._make = function (m, record) {
    var snapshot = {
      board: this._board.slice(),
      turn: this._turn,
      castling: { K: this._castling.K, Q: this._castling.Q, k: this._castling.k, q: this._castling.q },
      ep: this._ep,
      halfmove: this._halfmove,
      fullmove: this._fullmove,
      recorded: !!record,
      key: null
    };
    this._stack.push(snapshot);
    var board = this._board;
    var piece = board[m.from];
    var isCapture = !!m.captured;
    if (m.flags.indexOf('e') >= 0) {
      board[sq(fileOf(m.to), rankOf(m.from))] = null;
    }
    board[m.to] = m.promotion ? { type: m.promotion, color: m.color } : piece;
    board[m.from] = null;
    if (m.flags.indexOf('k') >= 0) {
      var homeK = m.color === 'w' ? 0 : 7;
      board[sq(5, homeK)] = board[sq(7, homeK)];
      board[sq(7, homeK)] = null;
    }
    if (m.flags.indexOf('q') >= 0 && m.piece === 'k') {
      var homeQ = m.color === 'w' ? 0 : 7;
      board[sq(3, homeQ)] = board[sq(0, homeQ)];
      board[sq(0, homeQ)] = null;
    }
    if (m.piece === 'k') {
      if (m.color === 'w') { this._castling.K = false; this._castling.Q = false; }
      else { this._castling.k = false; this._castling.q = false; }
    }
    var rookHomes = { 0: 'Q', 7: 'K', 56: 'q', 63: 'k' };
    if (rookHomes[m.from]) this._castling[rookHomes[m.from]] = false;
    if (rookHomes[m.to] && isCapture) this._castling[rookHomes[m.to]] = false;
    this._ep = -1;
    if (m.flags.indexOf('b') >= 0) {
      // Como chess.js: la casilla al paso solo se anota en el FEN si un peón
      // rival puede capturarla legalmente (si no, en el FEN se escribe '-').
      var epSquare = sq(fileOf(m.from), (rankOf(m.from) + rankOf(m.to)) / 2);
      var canCaptureEp = false;
      var epFile = fileOf(m.from);
      var epRank = rankOf(m.to);
      for (var efi = 0; efi < 2 && !canCaptureEp; efi++) {
        var ef2 = epFile + (efi === 0 ? -1 : 1);
        if (ef2 < 0 || ef2 > 7) continue;
        var epPiece = board[sq(ef2, epRank)];
        if (epPiece && epPiece.type === 'p' && epPiece.color === opposite(m.color)) {
          // Comprobar si la captura es legal (no deja al rey en jaque).
          var savedFrom = sq(ef2, epRank);
          var savedTo = epSquare;
          var moverPiece = board[savedFrom];
          var capturedPawn = board[sq(fileOf(m.to), epRank)];
          board[savedTo] = moverPiece;
          board[savedFrom] = null;
          board[sq(fileOf(m.to), epRank)] = null;
          var ksq = this._kingSquare(opposite(m.color));
          if (ksq < 0 || !this._isAttacked(ksq, m.color)) canCaptureEp = true;
          board[savedTo] = null;
          board[savedFrom] = moverPiece;
          board[sq(fileOf(m.to), epRank)] = capturedPawn;
        }
      }
      if (canCaptureEp) this._ep = epSquare;
    }
    this._halfmove = piece.type === 'p' || isCapture ? 0 : snapshot.halfmove + 1;
    if (m.color === 'b') this._fullmove = snapshot.fullmove + 1;
    this._turn = opposite(m.color);
    snapshot.key = this._positionKey();
    this._repetitions[snapshot.key] = (this._repetitions[snapshot.key] || 0) + 1;
    if (record) this._history.push(m._public);
    return snapshot;
  };

  Chess.prototype._unmake = function () {
    var snapshot = this._stack.pop();
    if (!snapshot) return null;
    var key = this._positionKey();
    if (this._repetitions[key]) this._repetitions[key]--;
    this._board = snapshot.board.slice();
    this._turn = snapshot.turn;
    this._castling = snapshot.castling;
    this._ep = snapshot.ep;
    this._halfmove = snapshot.halfmove;
    this._fullmove = snapshot.fullmove;
    if (snapshot.recorded) return this._history.pop();
    return null;
  };

  Chess.prototype._hasLegalMove = function () {
    var pseudo = this._pseudoMoves();
    for (var i = 0; i < pseudo.length; i++) {
      var m = pseudo[i];
      this._make(m, false);
      var king = this._kingSquare(m.color);
      var ok = king < 0 || !this._isAttacked(king, opposite(m.color));
      this._unmake();
      if (ok) return true;
    }
    return false;
  };

  /* Atajos internos para el motor de búsqueda: mismo resultado que la API
     pública, sin generar cadenas SAN. */
  Chess.prototype._legalMovesCount = function () {
    return this._legalMoves().length;
  };

  Chess.prototype._terminalState = function () {
    if (this._hasLegalMove()) return null;
    return this.isCheck() ? 'mate' : 'stalemate';
  };

  Chess.prototype._drawByRules = function () {
    return this._halfmove >= 100 || this._insufficientMaterial() ||
      this.isThreefoldRepetition();
  };

  Chess.prototype._legalMoves = function () {
    var pseudo = this._pseudoMoves();
    var legal = [];
    for (var i = 0; i < pseudo.length; i++) {
      var m = pseudo[i];
      this._make(m, false);
      var king = this._kingSquare(m.color);
      if (king < 0 || !this._isAttacked(king, opposite(m.color))) legal.push(m);
      this._unmake();
    }
    return legal;
  };

  Chess.prototype._sanBase = function (m, legal) {
    if (m.piece === 'k' && m.flags.indexOf('k') >= 0) return 'O-O';
    if (m.piece === 'k' && m.flags.indexOf('q') >= 0) return 'O-O-O';
    var dest = sqName(m.to);
    if (m.piece === 'p') {
      var san = m.captured ? FILES[fileOf(m.from)] + 'x' + dest : dest;
      if (m.promotion) san += '=' + SAN_LETTER[m.promotion];
      return san;
    }
    var disambiguation = '';
    var sameFile = false, sameRank = false, rivals = 0;
    for (var i = 0; i < legal.length; i++) {
      var other = legal[i];
      if (other === m || other.to !== m.to || other.piece !== m.piece || other.from === m.from) continue;
      rivals++;
      if (fileOf(other.from) === fileOf(m.from)) sameFile = true;
      if (rankOf(other.from) === rankOf(m.from)) sameRank = true;
    }
    if (rivals) {
      // SAN: si nadie comparte archivo, basta el archivo; si nadie comparte
      // fila, basta la fila; si hay rivales en ambos casos, casilla completa.
      if (!sameFile) disambiguation = FILES[fileOf(m.from)];
      else if (!sameRank) disambiguation = String(rankOf(m.from) + 1);
      else disambiguation = sqName(m.from);
    }
    return SAN_LETTER[m.piece] + disambiguation + (m.captured ? 'x' : '') + dest;
  };

  Chess.prototype._verbose = function (m, legal) {
    var base = this._sanBase(m, legal);
    var before = this.fen();
    this._make(m, false);
    var suffix = '';
    if (this.isCheck()) suffix = !this._hasLegalMove() ? '#' : '+';
    var after = this.fen();
    this._unmake();
    var pub = {
      color: m.color,
      piece: m.piece,
      from: sqName(m.from),
      to: sqName(m.to),
      san: base + suffix,
      captured: m.captured,
      promotion: m.promotion,
      flags: m.flags,
      before: before,
      after: after
    };
    m._public = pub;
    return pub;
  };

  Chess.prototype.moves = function (options) {
    options = options || {};
    var legal = this._legalMoves();
    if (options.square) {
      var fromSq = parseSq(options.square);
      legal = legal.filter(function (m) { return m.from === fromSq; });
    }
    if (options.verbose) {
      var self = this;
      // El SAN completo (con +/#) exige mirar la posición tras cada jugada.
      var allLegal = this._legalMoves();
      return legal.map(function (m) { return self._verbose(m, allLegal); });
    }
    var self2 = this;
    var allLegal2 = this._legalMoves();
    var seen = {};
    var out = [];
    legal.forEach(function (m) {
      var san = self2._verbose(m, allLegal2).san;
      if (!seen[san]) { seen[san] = true; out.push(san); }
    });
    return out;
  };

  Chess.prototype.move = function (move) {
    var legal = this._legalMoves();
    var chosen = null;
    if (typeof move === 'string') {
      var wanted = move.trim().replace(/0/g, 'O').replace(/[+#]+$/, '').replace(/[!?]+$/, '');
      for (var i = 0; i < legal.length; i++) {
        var base = this._sanBase(legal[i], legal).replace(/[+#]+$/, '');
        if (base === wanted) { chosen = legal[i]; break; }
      }
      if (!chosen) throw new Error('Jugada ilegal o desconocida: "' + move + '"');
    } else if (move && typeof move === 'object') {
      var from = parseSq(move.from);
      var to = parseSq(move.to);
      var letter = move.promotion || undefined;
      var candidates = legal.filter(function (m) {
        return m.from === from && m.to === to && (!m.promotion || m.promotion === (letter || 'q'));
      });
      if (!candidates.length) throw new Error('Jugada ilegal: ' + move.from + ' -> ' + move.to);
      chosen = candidates[0];
      if (letter) {
        var withLetter = candidates.filter(function (m) { return m.promotion === letter; });
        if (withLetter.length) chosen = withLetter[0];
      }
    } else {
      throw new Error('Jugada inválida.');
    }
    var pub = this._verbose(chosen, legal);
    chosen._public = pub;
    this._make(chosen, true);
    return pub;
  };

  Chess.prototype.undo = function () {
    var undone = this._unmake();
    return undone || null;
  };

  Chess.prototype.history = function (options) {
    options = options || {};
    if (options.verbose) {
      return this._history.map(function (m) {
        return {
          color: m.color, piece: m.piece, from: m.from, to: m.to, san: m.san,
          captured: m.captured, promotion: m.promotion, flags: m.flags,
          before: m.before, after: m.after
        };
      });
    }
    return this._history.map(function (m) { return m.san; });
  };

  Chess.prototype._insufficientMaterial = function () {
    var pieces = [];
    for (var i = 0; i < 64; i++) {
      var p = this._board[i];
      if (p && p.type !== 'k') pieces.push({ type: p.type, color: p.color, square: i });
    }
    if (pieces.length === 0) return true;
    if (pieces.length === 1) return pieces[0].type === 'b' || pieces[0].type === 'n';
    if (pieces.length === 2 && pieces[0].type === 'b' && pieces[1].type === 'b') {
      var c1 = (fileOf(pieces[0].square) + rankOf(pieces[0].square)) % 2;
      var c2 = (fileOf(pieces[1].square) + rankOf(pieces[1].square)) % 2;
      return pieces[0].color !== pieces[1].color && c1 === c2;
    }
    return false;
  };

  Chess.prototype.isThreefoldRepetition = function () {
    return (this._repetitions[this._positionKey()] || 0) >= 3;
  };

  Chess.prototype.isStalemate = function () {
    return !this.isCheck() && !this._hasLegalMove();
  };

  Chess.prototype.isCheckmate = function () {
    return this.isCheck() && !this._hasLegalMove();
  };

  Chess.prototype.isDraw = function () {
    return this._halfmove >= 100 || this._insufficientMaterial() ||
      this.isThreefoldRepetition() || this.isStalemate();
  };

  Chess.prototype.isGameOver = function () {
    return this.isCheckmate() || this.isStalemate() || this.isDraw();
  };

  Chess.prototype.loadPgn = function (pgn) {
    if (typeof pgn !== 'string') throw new Error('PGN inválido.');
    var fenHeader = pgn.match(/\[FEN\s+"([^"]+)"\]/);
    if (fenHeader) this.load(fenHeader[1]);
    else {
      this._resetBoard();
      this._history = [];
      this._stack = [];
      this._repetitions = {};
      this._notePosition();
    }
    var text = pgn
      .replace(/\[([^\]]*)\]/g, ' ')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\$[0-9]+/g, ' ');
    // Fuera las variantes (con anidamiento simple, suficiente para PGNs reales).
    var prev;
    do {
      prev = text;
      text = text.replace(/\([^()]*\)/g, ' ');
    } while (text !== prev);
    text = text.replace(/\d+\.(\.\.)?/g, ' ').replace(/\.\.\./g, ' ');
    var tokens = text.split(/\s+/).filter(Boolean);
    var results = { '1-0': 1, '0-1': 1, '1/2-1/2': 1, '*': 1 };
    for (var i = 0; i < tokens.length; i++) {
      var token = tokens[i];
      if (results[token]) continue;
      this.move(token);
    }
  };

  global.Chess = Chess;
})(window);

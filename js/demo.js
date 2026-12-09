/* Perfil de ejemplo (offline), en JavaScript puro. Son partidas reales de
   estilo romántico y de club, con el mismo esquema que devuelve la API:
   sirve para probar la plataforma sin conectar ninguna cuenta. */
(function (global) {
  'use strict';

  var DEMO_PGNS = [
    {
      opponent: 'Rival_1800', color: 'w', userRating: 1680, opponentRating: 1740, result: 'win',
      pgn: '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7\n' +
        '8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7\n' +
        '14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#'
    },
    {
      opponent: 'Tactico_Blitz', color: 'b', userRating: 1680, opponentRating: 1620, result: 'draw',
      pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6\n' +
        '8. Bb3 Ba7 9. Nbd2 Ne7 10. Nf1 Ng6 11. Ng3 c6 12. d4 Qc7 13. h3 Re8'
    },
    {
      opponent: 'Posicional_1700', color: 'w', userRating: 1680, opponentRating: 1710, result: 'win',
      pgn: '1. d4 Nf6 2. c4 e6 3. g3 d5 4. Bg2 Be7 5. Nf3 O-O 6. O-O dxc4 7. Qc2 a6\n' +
        '8. a4 Bd7 9. Qxc4 Bc6 10. Bf4 Nbd7 11. Nc3 Re8 12. Rfd1 Nb6 13. Qb3 Rb8'
    },
    {
      opponent: 'Luchador_1600', color: 'b', userRating: 1680, opponentRating: 1590, result: 'loss',
      pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#'
    },
    {
      opponent: 'Finales_1700', color: 'w', userRating: 1680, opponentRating: 1660, result: 'draw',
      pgn: '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Nf3 Be7 5. Bf4 O-O 6. e3 c6 7. Bd3 Nbd7\n' +
        '8. O-O Re8 9. Qc2 dxc4 10. Bxc4 Nb6 11. Bd3 Nfd5 12. Bg3 Nxc3 13. bxc3 Nd5'
    }
  ];

  function buildDemoProfile() {
    var games = DEMO_PGNS.map(function (g, i) {
      return {
        id: 'demo-' + i,
        url: '',
        pgn: g.pgn,
        color: g.color,
        opponent: g.opponent,
        userRating: g.userRating,
        opponentRating: g.opponentRating,
        result: g.result,
        timeControl: '600'
      };
    });
    var profile = global.Gambito.profile.analyzeGames(
      'lichess', 'demo', 'Perfil de demostración', { rapid: 1680, blitz: 1620 }, games
    );
    profile.username = 'demo';
    profile.source = 'demo';
    return profile;
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.demo = { buildDemoProfile: buildDemoProfile };
})(window);

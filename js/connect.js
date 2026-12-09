/* Pantalla de conexión, en JavaScript puro.
   Portada de Connect.tsx: hero, formulario de Lichess/Chess.com, estados de
   progreso y perfil de ejemplo. */
(function (global) {
  'use strict';

  var STATUS = [
    'Descargando tus partidas públicas…',
    'Reconstruyendo cada posición…',
    'Midiendo capturas, jaques y piezas colgadas…',
    'Extrayendo tu libro de aperturas real…',
    'Calibrando el clon a tu nivel…'
  ];

  function renderConnect(mount, opts) {
    var B = global.Gambito.bits;
    var platform = 'lichess';
    var status = null;
    var error = null;
    var timer = null;
    var steps = 0;

    mount.innerHTML =
      '<div class="landing">' +
      '<header class="landing-nav">' +
      '<a class="brand" href="#top"><span class="brand-mark">♞</span><span>Gambito<i>.</i></span></a>' +
      '<div class="nav-actions">' +
      '<button class="btn ghost" data-act="account">Mi cuenta</button>' +
      (opts.hasProfile ? '<button class="btn ghost" data-act="cancel">Volver a mi perfil</button>' : '') +
      '<a class="btn ghost" href="#como">Cómo funciona</a></div></header>' +
      '<main id="top" class="landing-main">' +
      '<section class="hero"><div class="hero-copy">' +
      B.badge('Ajedrez basado en tus partidas reales', 'accent') +
      '<h1>Deja de estudiar ajedrez genérico.<br />Aprende <em>tu</em> ajedrez.</h1>' +
      '<p class="lead">Conecta tu cuenta de Lichess o Chess.com. Analizamos tus partidas, dibujamos tu ADN de ' +
      'estilo y creamos un clon que juega como tú: tus aperturas, tus manías, tus errores. ' +
      'Después entrenas justo lo que te quita puntos en tu rango de Elo. Y con el nuevo <strong>Análisis de partida</strong> ' +
      '(con las evaluaciones de Lichess cuando están disponibles) ves jugada a jugada dónde se te escapó la partida.</p>' +
      '<div class="hero-cta"><a class="btn primary" href="#conectar">Analizar mis partidas</a>' +
      '<button class="btn ghost" data-act="demo">Ver con perfil de ejemplo</button></div>' +
      '<ul class="hero-points">' +
      '<li>Sin contraseñas ni API keys: solo partidas públicas.</li>' +
      '<li>El clon se calibra a tu Elo, no a un nivel inventado.</li>' +
      '<li>Táctica extraída de patrones que sí se fallan en partidas reales.</li></ul></div>' +
      '<div class="hero-visual"><div class="hero-board" data-role="hero-board"></div>' +
      '<div class="float-card float-a"><span class="float-label">Tu estilo</span><strong>Atacante de rey</strong><span>Táctica 71 · Riesgo 63</span></div>' +
      '<div class="float-card float-b"><span class="float-label">Tu clon</span><strong>«Juego como tú»</strong><span>3 partidas · 1.680 Elo</span></div>' +
      '</div></section>' +
      '<section id="conectar" class="connect-section"><div class="card connect-card">' +
      '<div class="connect-copy">' +
      '<p class="kicker">Paso 1 de 3</p><h2>Conecta tu cuenta</h2>' +
      '<p>Usamos las últimas ~45 partidas valoradas para construir tu perfil. Si tu cuenta es privada, prueba el perfil de ejemplo.</p>' +
      '<div class="platform-tabs">' +
      '<button data-platform="lichess" class="active"><span class="platform-dot lichess"></span> Lichess</button>' +
      '<button data-platform="chess.com"><span class="platform-dot chesscom"></span> Chess.com</button></div>' +
      '<form class="connect-form" data-role="form">' +
      '<input data-role="username" placeholder="p. ej. DrNykterstein" aria-label="Nombre de usuario" />' +
      '<button class="btn primary" data-role="submit">Construir mi perfil</button></form>' +
      '<div data-role="status-slot"></div>' +
      '<p class="fineprint">No guardamos tus partidas en ningún servidor. Todo el análisis ocurre en tu navegador ' +
      'y tu perfil se queda en este dispositivo.</p></div>' +
      '<div class="connect-side"><p class="kicker">Qué obtienes</p><ul class="deliverables">' +
      '<li><span>01</span> ADN de estilo con 6 ejes y tus manías reales.</li>' +
      '<li><span>02</span> Un clon que abre con tu repertorio y falla como tú.</li>' +
      '<li><span>03</span> Plan de entrenamiento por Elo, no por teoría.</li>' +
      '<li><span>04</span> Análisis de partida estilo Lichess, guardado en tu cuenta.</li></ul></div>' +
      '</div></section>' +
      '<section id="como" class="how"><p class="kicker">Cómo funciona</p><h2>Del historial de partidas al tablero</h2>' +
      '<div class="how-grid">' +
      '<article><span class="how-number">01</span><h3>Leemos tus partidas</h3>' +
      '<p>Descargamos tus partidas públicas y reconstruimos cada jugada. Nada de encuestas de estilo: medimos lo que haces en el tablero.</p></article>' +
      '<article><span class="how-number">02</span><h3>Construimos tu clon</h3>' +
      '<p>Un motor con tu libro de aperturas, tu agresividad, tu tendencia a cambiar piezas y tu frecuencia real de errores. No es una estimación: juega con tus datos.</p></article>' +
      '<article><span class="how-number">03</span><h3>Entrenas lo que falla</h3>' +
      '<p>Tácticas filtradas por tu rango y tus puntos débiles, ejercicios estratégicos y partidas contra tu clon para convertir el patrón en reflejo.</p></article>' +
      '</div></section>' +
      '<section class="features">' +
      '<div class="feature">' + B.badge('ADN de estilo') + '<h3>Seis ejes, cero humo</h3>' +
      '<p>Ataque, táctica, apertura, finales, solidez y riesgo. Cada número sale de tus jugadas: capturas, jaques, enroques, dama temprana, piezas colgadas.</p></div>' +
      '<div class="feature">' + B.badge('Clon') + '<h3>Tu repertorio, tus manías</h3>' +
      '<p>Empieza con las aperturas que tú juegas y comete errores a la frecuencia que tú los cometes. Ganarle significa que ya sabes castigar tu propio juego.</p></div>' +
      '<div class="feature">' + B.badge('Táctica útil') + '<h3>Del patrón a la partida</h3>' +
      '<p>Cada ejercicio explica dónde aparece ese motivo en partidas de tu nivel y cómo detectarlo antes de mover. Sin puzzles de composición irreales.</p></div>' +
      '<div class="feature">' + B.badge('Análisis · Lichess') + '<h3>Tu partida, jugada a jugada</h3>' +
      '<p>Pega un enlace de Lichess o un PGN y verás la barra de evaluación, la curva de la partida, la mejor jugada y ' +
      'la clasificación de cada movimiento (libro, imprecisión, error, grave) con la precisión de cada jugador.</p></div>' +
      '<div class="feature">' + B.badge('Cuentas') + '<h3>Tu progreso, por cuenta</h3>' +
      '<p>Crea tu cuenta con correo o entra con Google. Cada cuenta guarda su propio ADN, su progreso, sus partidas y ' +
      'sus análisis — todo en este dispositivo, sin contraseñas en claro.</p></div>' +
      '</section>' +
      '<section class="honesty"><div><p class="kicker">Transparencia</p><h2>Qué es y qué no es el clon</h2></div>' +
      '<p>El clon es un motor de búsqueda propio, calibrado con la profundidad de cálculo y la tasa de error que medimos en tus partidas. ' +
      'Su apertura es literalmente tuya. No es una red neuronal que te imita al 100%, y no promete un Elo exacto: promete castigar los mismos ' +
      'patrones que tú fallas, que es lo que necesitas para mejorar.</p></section>' +
      '</main>' +
      '<footer class="landing-footer"><span class="brand small"><span class="brand-mark">♞</span> Gambito<i>.</i></span>' +
      '<span>Hecho para jugadores de club que quieren subir de nivel con datos, no con promesas.</span></footer>' +
      '</div>';

    global.Gambito.board.createBoard(mount.querySelector('[data-role="hero-board"]'), {
      fen: 'r1bq1rk1/ppp2ppp/2np1n2/4p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8',
      interactive: false,
      orientation: 'w'
    });

    var input = mount.querySelector('[data-role="username"]');
    var submit = mount.querySelector('[data-role="submit"]');
    var statusSlot = mount.querySelector('[data-role="status-slot"]');
    var form = mount.querySelector('[data-role="form"]');
    var tabs = mount.querySelectorAll('[data-platform]');

    function paintStatus() {
      var html = '';
      if (status) html += '<div class="status"><span class="spinner"></span>' + B.escapeHtml(status) + '</div>';
      if (error) html += '<p class="error">' + B.escapeHtml(error) + '</p>';
      statusSlot.innerHTML = html;
      submit.disabled = !!status;
      submit.textContent = status ? 'Analizando…' : 'Construir mi perfil';
      input.disabled = !!status;
    }

    function stopTimer() {
      if (timer) { clearInterval(timer); timer = null; }
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        platform = tab.getAttribute('data-platform');
        tabs.forEach(function (t) { t.classList.toggle('active', t === tab); });
        input.placeholder = platform === 'lichess' ? 'p. ej. DrNykterstein' : 'p. ej. hikaru';
      });
    });

    var cancelBtn = mount.querySelector('[data-act="cancel"]');
    if (cancelBtn && opts.onCancel) cancelBtn.addEventListener('click', opts.onCancel);

    var accountBtn = mount.querySelector('[data-act="account"]');
    if (accountBtn && opts.onOpenAccount) accountBtn.addEventListener('click', opts.onOpenAccount);

    mount.querySelector('[data-act="demo"]').addEventListener('click', function () {
      error = null;
      opts.onProfile(global.Gambito.demo.buildDemoProfile());
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      analyze();
    });

    async function analyze() {
      var username = input.value;
      if (!username.trim()) {
        error = 'Escribe tu nombre de usuario.';
        paintStatus();
        return;
      }
      error = null;
      steps = 0;
      status = STATUS[0];
      paintStatus();
      timer = window.setInterval(function () {
        steps = Math.min(steps + 1, STATUS.length - 1);
        status = STATUS[steps];
        paintStatus();
      }, 900);
      try {
        var result = await global.Gambito.api.fetchGames(platform, username);
        if (!result.games.length) throw new Error('No hay partidas públicas recientes para analizar.');
        // Guardar las partidas en la cuenta actual para poder analizarlas luego.
        try {
          var uid = (global.Gambito.accounts.currentUser() || {}).id || 'invitado';
          global.Gambito.accounts.data.saveGames(uid, result.games);
        } catch (e) {}
        var profile = global.Gambito.profile.analyzeGames(
          platform, username.trim(), username.trim(), result.ratings, result.games
        );
        status = 'Listo. Construyendo tu perfil…';
        paintStatus();
        stopTimer();
        opts.onProfile(profile);
      } catch (err) {
        stopTimer();
        status = null;
        error = err instanceof Error ? err.message : 'Algo salió mal. Inténtalo de nuevo.';
        paintStatus();
      }
    }

    paintStatus();

    return {
      destroy: function () { stopTimer(); }
    };
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.connect = { renderConnect: renderConnect };
})(window);

/* Contenido del curso (tácticas y lecciones), en JavaScript puro. */
(function (global) {
  'use strict';

  
  /**
   * Tácticas verificadas: cada línea se comprueba con chess.js y con el motor
   * (ver scripts/validate-content.mjs). Todas nacen de patrones que aparecen en
   * partidas reales de club, no de composiciones artificiales.
   */
  const TACTICS = [
    {
      id: 'mate-pasillo',
      title: 'El mate del pasillo',
      fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
      solution: ['Ra8#'],
      motif: 'mate',
      minElo: 0,
      maxElo: 2200,
      prompt: 'Las negras confiaron en su cadena de peones. Juega y gana.',
      why: 'El rey negro no tiene casilla de escape: f7, g7 y h7 están ocupados por sus propios peones. La torre entra por la octava fila y da mate. Este patrón decide miles de partidas por debajo de 1600 Elo.',
      realGames: 'Aparece cuando un jugador cambia todas las piezas y olvida crear una casilla de escape (h6 o f6) para su rey.',
    },
    {
      id: 'mate-ahogado',
      title: 'Mate ahogado',
      fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
      solution: ['Nf7#'],
      motif: 'mate',
      minElo: 600,
      maxElo: 2000,
      prompt: 'Tu caballo está cerca del rey. Encuentra el mate en una jugada.',
      why: 'El rey de h8 está encerrado por su propia torre en g8 y sus peones de g7 y h7. El caballo en f7 da jaque y ninguna pieza negra puede capturarlo: mate ahogado.',
      realGames: 'Es el mismo mecanismo del mate de la coz: piezas propias tapando las salidas del rey.',
    },
    {
      id: 'tenedor-c7',
      title: 'Tenedor de caballo en c7',
      fen: 'r3k3/1p3ppp/8/1N6/8/8/PP3PPP/6K1 w - - 0 1',
      solution: ['Nc7+', 'Kd7', 'Nxa8'],
      motif: 'tenedor',
      minElo: 400,
      maxElo: 1800,
      prompt: 'El rey y la torre negra están mal colocados. Gana material.',
      why: 'Nc7+ ataca al rey de e8 y a la torre de a8 al mismo tiempo. El rey debe moverse y el caballo captura la torre: ganas una torre limpia.',
      realGames: 'Los tenedores de caballo contra rey y torre son la táctica más rentable entre 800 y 1400 Elo, sobre todo con el rey sin enrocar.',
    },
    {
      id: 'horquilla-dama',
      title: 'Pieza colgada: la dama regalada',
      fen: '4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1',
      solution: ['Rxd5'],
      motif: 'pieza-colgada',
      minElo: 0,
      maxElo: 1400,
      prompt: 'Antes de mover, revisa qué piezas del rival no tienen defensa.',
      why: 'La dama de d5 no está defendida por nada. La torre la captura gratis. Regla de oro: en cada jugada, mira todas las capturas disponibles antes de pensar en tu plan.',
      realGames: 'La mitad de las derrotas por debajo de 1200 Elo vienen de piezas sin defensa y de no revisar las capturas del rival.',
    },
    {
      id: 'clavada-absoluta',
      title: 'Clavada contra el rey',
      fen: '4k3/8/4n3/8/8/8/8/4R1K1 w - - 0 1',
      solution: ['Rxe6+'],
      motif: 'clavada',
      minElo: 500,
      maxElo: 1800,
      prompt: 'La torre y el caballo comparten columna con el rey. Aprovéchalo.',
      why: 'El caballo de e6 está clavado contra su rey: no puede moverse. Rxe6+ gana una pieza entera y el rey negro, a dos casillas, no puede recuperarla.',
      realGames: 'Reconocer una clavada absoluta evita perder piezas y permite ganar material sin cálculo profundo.',
    },
    {
      id: 'desviacion-torre',
      title: 'Desviación con jaque',
      fen: '4k2q/8/8/8/8/8/8/R5K1 w - - 0 1',
      solution: ['Ra8+', 'Kd7', 'Rxh8'],
      motif: 'desviacion',
      minElo: 500,
      maxElo: 1900,
      prompt: 'El rey negro tapa la columna de tu torre. Oblígale a moverse.',
      why: 'Ra8+ clava al rey en la octava fila y deja la dama de h8 sin protección. Tras el jaque, Rxh8 gana la dama. Primero el jaque, después la captura.',
      realGames: 'Ordenar los jaques es la habilidad que más Elo sube entre 800 y 1500: muchas piezas se ganan porque el rey está en medio.',
    },
    {
      id: 'descubierta-dama',
      title: 'Jaque descubierto',
      fen: '3k1q2/8/8/8/3N4/8/8/3R2K1 w - - 0 1',
      solution: ['Ne6+', 'Ke8', 'Nxf8'],
      motif: 'descubierta',
      minElo: 700,
      maxElo: 2000,
      prompt: 'Mueve el caballo y deja que la torre hable.',
      why: 'Al mover el caballo se descubre el jaque de la torre de d1 sobre el rey de d8. El caballo, además, ataca la dama de f8: jaque descubierto con ganancia de dama.',
      realGames: 'Los jaques descubiertos son frecuentes cuando una torre y un alfil quedan alineados con el rey y una pieza se interpone.',
    },
    {
      id: 'promocion-jaque',
      title: 'Coronar con jaque',
      fen: '3k4/1P6/8/8/8/8/8/7K w - - 0 1',
      solution: ['b8=Q+'],
      motif: 'promocion',
      minElo: 0,
      maxElo: 1400,
      prompt: 'Tu peón está a una casilla. Coronar sin dar jaque desperdicia tiempo.',
      why: 'b8=Q+ corona dando jaque en la octava fila, así que las negras deben responder antes de poder atacar tu peón o tu rey. Coronar con jaque es coronar con tempo.',
      realGames: 'En finales de peones, coronar dando jaque evita contrajuegos desagradables del rival.',
    },
    {
      id: 'tenedor-d6',
      title: 'Tenedor de caballo en d6',
      fen: '2k5/1r6/8/8/4N3/8/5PPP/6K1 w - - 0 1',
      solution: ['Nd6+', 'Kd7', 'Nxb7'],
      motif: 'tenedor',
      minElo: 400,
      maxElo: 1700,
      prompt: 'El rey y la torre negros están a un salto de caballo. Gana material.',
      why: 'Nd6+ da jaque al rey de c8 y ataca la torre de b7. El rey debe moverse y el caballo captura la torre: una pieza de 3 puntos se lleva una de 5.',
      realGames: 'Los tenedores dobles rey-torre son la forma más rápida de ganar material cuando el rey está en la octava o séptima fila.',
    },
  ];
  
  const LESSONS = [
    {
      id: 'apertura-3-reglas',
      title: 'Las tres reglas de la apertura',
      category: 'Aperturas',
      minElo: 0,
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      intro:
        'Toda apertura sana cumple tres reglas: ocupa el centro, desarrolla piezas menores y enroca. No necesitas memorizar 20 jugadas: necesitas entender el orden.',
      steps: [
        { san: 'e4', text: 'Ocupas el centro y abres diagonales para tu alfil y tu dama. El peón de rey es la jugada más directa.' },
        { san: 'e5', text: 'Las negras responden simétricamente: también quieren el centro.' },
        { san: 'Nf3', text: 'Desarrollas un caballo atacando e5. Cada jugada debe hacer algo: desarrollar y amenazar a la vez.' },
        { san: 'Nc6', text: 'Las negras defienden el peón y desarrollan su caballo.' },
        { san: 'Bc4', text: 'El alfil apunta a f7, la casilla más débil del enroque negro. Ojo a esta diagonal: es la base de la italiana.' },
        { san: 'Bc5', text: 'Las negras copian el plan y apuntan a f2.' },
        { san: 'O-O', text: 'Enrocas: rey seguro y torre activada. Antes de atacar, protege.' },
        { san: 'Nf6', text: 'Las negras desarrollan y presionan e4. La partida entra en terreno conocido.' },
      ],
      takeaway:
        'En tus próximas 10 partidas: 1) peón central, 2) dos piezas menores, 3) enroque. Si haces esas tres cosas antes de la jugada 10, ya juegas mejor que la media de tu rango.',
    },
    {
      id: 'italiana-plan',
      title: 'La italiana: plan antes que memoria',
      category: 'Aperturas',
      minElo: 600,
      fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 3',
      intro:
        'La italiana no se gana por trucos, sino por el plan: c3 y d4 para construir un centro sólido y luego atacar con las piezas. Esta es la apertura más útil para aprender a jugar posiciones normales.',
      steps: [
        { san: 'c3', text: 'Preparas d4 sin permitir que el caballo de c6 te lo impida. Aprendes a preparar un avance central.' },
        { san: 'Nf6', text: 'Las negras desarrollan y presionan e4. El caballo de f6 es su pieza más molesta.' },
        { san: 'd3', text: 'Proteges e4 y abres el alfil de c1. Simple y sólido: no toda jugada tiene que ser agresiva.' },
        { san: 'd6', text: 'Las negras consolidan e5. Ahora el plan blanco es lento pero claro: Re1, Bg5, Nbd2 e ir al centro.' },
        { san: 'O-O', text: 'Enroque corto: rey seguro y torre conectada. Podrás doblar torres en la columna e cuando se abra.' },
      ],
      takeaway:
        'Con blancas en la italiana: c3, d3 y enroque corto antes de lanzar cualquier ataque. Con negras: copia la estructura y busca el contrajuego en d5 o f5, nunca en el flanco de dama sin motivo.',
    },
    {
      id: 'colgadas',
      title: 'Piezas colgadas: tu fuga de puntos nº1',
      category: 'Estrategia',
      minElo: 0,
      fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 1',
      intro:
        'Antes de cada jugada hay una comprobación de dos segundos que cambia tu Elo: ¿qué piezas mías no tienen defensa? ¿Qué capturas tiene el rival? En este tipo de posiciones se decide la mayoría de partidas de club.',
      steps: [
        { san: 'Bg5', text: 'Clavas el caballo de f6 contra la dama. Una pieza clavada no puede moverse sin perder material.' },
        { san: 'h6', text: 'Las negras atacan al alfil. Ojo: h6 debilita g6, pero es la forma estándar de preguntar.' },
        { san: 'Bh4', text: 'Mantienes la clavada y no regalas el alfil. La paciencia conserva la ventaja.' },
        { san: 'g5', text: 'Las negras empujan peones delante de su rey. Este avance es un error posicional típico: debilita f5, h5 y g6.' },
        { san: 'Bg3', text: 'Retiras el alfil y dejas la debilidad negra grabada. Aprendes a no capturar solo porque puedes: aquí Bxg5 pierde la ventaja.' },
      ],
      takeaway:
        'Rutina de 3 segundos antes de mover: capturas del rival, piezas colgadas propias, jaques posibles. Escríbela en un papel junto al monitor.',
    },
    {
      id: 'clavada-leccion',
      title: 'La clavada que gana material',
      category: 'Estrategia',
      minElo: 400,
      fen: '4k3/4n3/8/8/8/8/8/4R1K1 w - - 0 1',
      intro:
        'Una clavada es una pieza que no puede moverse porque dejaría a su rey en jaque. La forma más fácil de ganar material en ajedrez de club: encuentra la clavada, ataca la pieza clavada y captúrala.',
      steps: [
        { san: 'Rxe7+', text: 'El caballo está clavado contra el rey: no puede escapar. La torre lo captura con jaque.' },
        { san: 'Kd8', text: 'El rey negro debe recuperar la calma y alejarse; el caballo ya está perdido.' },
        { san: 'Rd7+', text: 'Jaque otra vez y control del centro. La torre activa domina el tablero, y las negras no tienen contrajuego.' },
      ],
      takeaway:
        'Busca piezas alineadas con su rey en filas, columnas y diagonales. Una pieza clavada es una pieza muerta: atrápala con una pieza de menor valor o captúrala directamente.',
    },
    {
      id: 'torre-columna',
      title: 'Torres en la columna abierta',
      category: 'Estrategia',
      minElo: 700,
      fen: 'r4rk1/pp3ppp/2n5/2p5/8/2N1P3/PP2BPPP/R2R2K1 w - - 0 1',
      intro:
        'Las torres valen 5 puntos pero no hacen nada en la esquina. La columna abierta (sin peones) es su autopista: controlarla antes que el rival es una ventaja que dura toda la partida.',
      steps: [
        { san: 'Rd6', text: 'Doblas la torre en la columna abierta. Desde d6 presiona c6 y b6 y se prepara para entrar en la séptima fila.' },
        { san: 'Na5', text: 'Las negras apartan el caballo atacado y buscan contrajuego en el flanco de dama.' },
        { san: 'Rad1', text: 'Ahora las dos torres comparten la columna: la torre delantera vale por dos. Es la imagen clásica de la ventaja posicional.' },
      ],
      takeaway:
        'Si hay una columna sin peones, coloca una torre ahí y pon la otra detrás. Si no hay columna abierta, crea una abriendo un peón con apoyo, no solo por abrir.',
    },
    {
      id: 'rey-activo',
      title: 'El rey es una pieza en el final',
      category: 'Finales',
      minElo: 300,
      fen: '8/8/8/4k3/8/8/3PK3/8 w - - 0 1',
      intro:
        'En el medio juego el rey se esconde; en el final el rey es un peón fuerte. La técnica de los finales de peones se reduce a una idea: activa tu rey antes de empujar el peón.',
      steps: [
        { san: 'Kd3', text: 'El rey sale de la casilla de inicio y acompaña al peón. Jugar d4 sin rey no gana: el rey negro llegaría antes a d5.' },
        { san: 'Kd5', text: 'El rey negro se activa y se coloca frente al peón: es su mejor defensa.' },
        { san: 'Kc3', text: 'Rodeas por el flanco. La oposición (reyes enfrentados con una casilla entre ellos) decide quién gana espacio.' },
        { san: 'Kc5', text: 'El negro copia y mantiene la simetría. Ahora el detalle: quien tenga el turno debe ceder.' },
        { san: 'Kb3', text: 'Buscas el flanco con más espacio. Si tu rey está delante del peón y tiene casillas, el peón corona.' },
      ],
      takeaway:
        'En un final de rey y peón: rey delante del peón, empuja el peón detrás de él y usa la oposición para ganar casillas. Práctica aparte: juega 20 finales de rey y peón contra rey.',
    },
    {
      id: 'dos-torres',
      title: 'Mate de dos torres paso a paso',
      category: 'Finales',
      minElo: 300,
      fen: '4k3/8/8/8/8/8/R7/1R5K w - - 0 1',
      intro:
        'El mate de dos torres es el final más fácil y el más fallado. La regla es simple: una torre corta, la otra empuja, nunca se acercan al rey lo suficiente para ser capturadas. Esta es una línea modelo.',
      steps: [
        { san: 'Ra7', text: 'La torre de a2 corta la séptima fila. El rey negro pierde c7, d7 y e7: su mundo se reduce a la octava fila.' },
        { san: 'Kd8', text: 'El rey intenta arrimarse a la torre. Recuerda: una torre a dos filas de distancia nunca puede ser capturada.' },
        { san: 'Rb8#', text: 'La segunda torre entra en la octava fila protegida por la primera: mate. La escalera se cierra.' },
      ],
      takeaway:
        'Practica este mate en 30 segundos: una torre en la séptima, otra en la octava. Si el rey se acerca, aleja la torre una fila y repite.',
    },
    {
      id: 'calculo-jaques',
      title: 'Cálculo: jaques, capturas y amenazas',
      category: 'Cálculo',
      minElo: 800,
      fen: '2r3k1/1p3ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1',
      intro:
        'El cálculo no es magia: es un orden de comprobación. En cada posición revisa jaques, capturas y amenazas (JCA) del rival, y luego los tuyos. Este hábito evita el 70% de las jugadas malas en partidas reales.',
      steps: [
        { san: 'Rxb7', text: 'Las negras tienen una debilidad en b7 y la torre la captura. Antes comprobamos: ¿el rival tiene jaques o capturas fuertes? No en esta posición.' },
        { san: 'Rc2', text: 'El rival busca su propia captura en la segunda fila. En una partida real esto es una amenaza que debiste ver con JCA.' },
        { san: 'Rb8+', text: 'Ahora sí: jaque primero. La torre entra por la octava y las negras deben responder al rey, no pueden comer tu peón.' },
        { san: 'Rc8', text: 'La torre bloquea el jaque, pero la octava fila sigue siendo tuya.' },
        { san: 'Rxc8#', text: 'Capturas la torre que bloqueaba y das mate: el rey sigue atrapado por sus propios peones. Jaque, captura, mate.' },
      ],
      takeaway:
        'Antes de mover, di en voz baja: jaques, capturas, amenazas. Aplica el orden también a las jugadas del rival. Este es el hábito que más Elo da por minuto invertido.',
    },
  ];
  
  const MOTIF_LABEL = {
    tenedor: 'Tenedor',
    clavada: 'Clavada',
    descubierta: 'Jaque descubierto',
    'mate-en-dos': 'Mate en dos',
    mate: 'Mate',
    sobrecarga: 'Defensor sobrecargado',
    'pieza-colgada': 'Pieza colgada',
    promocion: 'Promoción',
    desviacion: 'Desviación / rayos X',
  };
  
  function tacticsForElo(rating) {
    const inRange = TACTICS.filter((t) => rating >= t.minElo && rating <= t.maxElo);
    return inRange.length >= 4 ? inRange : TACTICS;
  }
  
  function lessonsForElo(rating) {
    return [...LESSONS].sort((a, b) => Math.abs(a.minElo - rating) - Math.abs(b.minElo - rating));
  }
  

  global.Gambito = global.Gambito || {};
  global.Gambito.content = { TACTICS: TACTICS, LESSONS: LESSONS, MOTIF_LABEL: MOTIF_LABEL, tacticsForElo: tacticsForElo, lessonsForElo: lessonsForElo };
})(window);

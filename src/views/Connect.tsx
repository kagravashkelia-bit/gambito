import { useState } from 'react';
import { Board } from '../components/Board';
import { Badge, Card } from '../components/Bits';
import { fetchGames } from '../lib/api';
import { analyzeGames } from '../lib/profile';
import { buildDemoProfile } from '../lib/demo';
import type { Platform, StyleProfile } from '../lib/types';

interface Props {
  onProfile: (p: StyleProfile) => void;
  onCancel?: () => void;
  hasProfile: boolean;
}

const STATUS = [
  'Descargando tus partidas públicas…',
  'Reconstruyendo cada posición…',
  'Midiendo capturas, jaques y piezas colgadas…',
  'Extrayendo tu libro de aperturas real…',
  'Calibrando el clon a tu nivel…',
];

export function Connect({ onProfile, onCancel, hasProfile }: Props) {
  const [platform, setPlatform] = useState<Platform>('lichess');
  const [username, setUsername] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function analyze() {
    if (!username.trim()) {
      setError('Escribe tu nombre de usuario.');
      return;
    }
    setError(null);
    let i = 0;
    setStatus(STATUS[0]);
    const timer = window.setInterval(() => {
      i = Math.min(i + 1, STATUS.length - 1);
      setStatus(STATUS[i]);
    }, 900);
    try {
      const { games, ratings } = await fetchGames(platform, username);
      if (!games.length) throw new Error('No hay partidas públicas recientes para analizar.');
      const profile = analyzeGames(platform, username.trim(), username.trim(), ratings, games);
      setStatus('Listo. Construyendo tu perfil…');
      window.clearInterval(timer);
      onProfile(profile);
    } catch (e) {
      window.clearInterval(timer);
      setStatus(null);
      setError(e instanceof Error ? e.message : 'Algo salió mal. Inténtalo de nuevo.');
    }
  }

  function demo() {
    setError(null);
    onProfile(buildDemoProfile());
  }

  return (
    <div className="landing">
      <header className="landing-nav">
        <a className="brand" href="#top">
          <span className="brand-mark">♞</span>
          <span>
            Gambito<i>.</i>
          </span>
        </a>
        <div className="nav-actions">
          {hasProfile && onCancel && (
            <button type="button" className="btn ghost" onClick={onCancel}>
              Volver a mi perfil
            </button>
          )}
          <a className="btn ghost" href="#como">
            Cómo funciona
          </a>
        </div>
      </header>

      <main id="top" className="landing-main">
        <section className="hero">
          <div className="hero-copy">
            <Badge tone="accent">Ajedrez basado en tus partidas reales</Badge>
            <h1>
              Deja de estudiar ajedrez genérico.
              <br />
              Aprende <em>tu</em> ajedrez.
            </h1>
            <p className="lead">
              Conecta tu cuenta de Lichess o Chess.com. Analizamos tus partidas, dibujamos tu ADN de
              estilo y creamos un clon que juega como tú: tus aperturas, tus manías, tus errores.
              Después entrenas justo lo que te quita puntos en tu rango de Elo.
            </p>
            <div className="hero-cta">
              <a className="btn primary" href="#conectar">
                Analizar mis partidas
              </a>
              <button type="button" className="btn ghost" onClick={demo}>
                Ver con perfil de ejemplo
              </button>
            </div>
            <ul className="hero-points">
              <li>Sin contraseñas ni API keys: solo partidas públicas.</li>
              <li>El clon se calibra a tu Elo, no a un nivel inventado.</li>
              <li>Táctica extraída de patrones que sí se fallan en partidas reales.</li>
            </ul>
          </div>

          <div className="hero-visual">
            <div className="hero-board">
              <Board
                fen="r1bq1rk1/ppp2ppp/2np1n2/4p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8"
                interactive={false}
                orientation="w"
              />
            </div>
            <div className="float-card float-a">
              <span className="float-label">Tu estilo</span>
              <strong>Atacante de rey</strong>
              <span>Táctica 71 · Riesgo 63</span>
            </div>
            <div className="float-card float-b">
              <span className="float-label">Tu clon</span>
              <strong>«Juego como tú»</strong>
              <span>3 partidas · 1.680 Elo</span>
            </div>
          </div>
        </section>

        <section id="conectar" className="connect-section">
          <Card className="connect-card">
            <div className="connect-copy">
              <p className="kicker">Paso 1 de 3</p>
              <h2>Conecta tu cuenta</h2>
              <p>
                Usamos las últimas ~45 partidas valoradas para construir tu perfil. Si tu cuenta es
                privada, prueba el perfil de ejemplo.
              </p>
              <div className="platform-tabs">
                <button
                  type="button"
                  className={platform === 'lichess' ? 'active' : ''}
                  onClick={() => setPlatform('lichess')}
                >
                  <span className="platform-dot lichess" /> Lichess
                </button>
                <button
                  type="button"
                  className={platform === 'chess.com' ? 'active' : ''}
                  onClick={() => setPlatform('chess.com')}
                >
                  <span className="platform-dot chesscom" /> Chess.com
                </button>
              </div>
              <form
                className="connect-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void analyze();
                }}
              >
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={platform === 'lichess' ? 'p. ej. DrNykterstein' : 'p. ej. hikaru'}
                  aria-label="Nombre de usuario"
                  disabled={Boolean(status)}
                />
                <button type="submit" className="btn primary" disabled={Boolean(status)} aria-busy={Boolean(status)}>
                  {status ? 'Analizando…' : 'Construir mi perfil'}
                </button>
              </form>
              {status && (
                <div className="status">
                  <span className="spinner" />
                  {status}
                </div>
              )}
              {error && <p className="error">{error}</p>}
              <p className="fineprint">
                No guardamos tus partidas en ningún servidor. Todo el análisis ocurre en tu navegador
                y tu perfil se queda en este dispositivo.
              </p>
            </div>
            <div className="connect-side">
              <p className="kicker">Qué obtienes</p>
              <ul className="deliverables">
                <li>
                  <span>01</span> ADN de estilo con 6 ejes y tus manías reales.
                </li>
                <li>
                  <span>02</span> Un clon que abre con tu repertorio y falla como tú.
                </li>
                <li>
                  <span>03</span> Plan de entrenamiento por Elo, no por teoría.
                </li>
              </ul>
            </div>
          </Card>
        </section>

        <section id="como" className="how">
          <p className="kicker">Cómo funciona</p>
          <h2>Del historial de partidas al tablero</h2>
          <div className="how-grid">
            <article>
              <span className="how-number">01</span>
              <h3>Leemos tus partidas</h3>
              <p>
                Descargamos tus partidas públicas y reconstruimos cada jugada. Nada de encuestas de
                estilo: medimos lo que haces en el tablero.
              </p>
            </article>
            <article>
              <span className="how-number">02</span>
              <h3>Construimos tu clon</h3>
              <p>
                Un motor con tu libro de aperturas, tu agresividad, tu tendencia a cambiar piezas y
                tu frecuencia real de errores. No es una estimación: juega con tus datos.
              </p>
            </article>
            <article>
              <span className="how-number">03</span>
              <h3>Entrenas lo que falla</h3>
              <p>
                Tácticas filtradas por tu rango y tus puntos débiles, ejercicios estratégicos y
                partidas contra tu clon para convertir el patrón en reflejo.
              </p>
            </article>
          </div>
        </section>

        <section className="features">
          <div className="feature">
            <Badge>ADN de estilo</Badge>
            <h3>Seis ejes, cero humo</h3>
            <p>
              Ataque, táctica, apertura, finales, solidez y riesgo. Cada número sale de tus jugadas:
              capturas, jaques, enroques, dama temprana, piezas colgadas.
            </p>
          </div>
          <div className="feature">
            <Badge>Clon</Badge>
            <h3>Tu repertorio, tus manías</h3>
            <p>
              Empieza con las aperturas que tú juegas y comete errores a la frecuencia que tú los
              cometes. Ganarle significa que ya sabes castigar tu propio juego.
            </p>
          </div>
          <div className="feature">
            <Badge>Táctica útil</Badge>
            <h3>Del patrón a la partida</h3>
            <p>
              Cada ejercicio explica dónde aparece ese motivo en partidas de tu nivel y cómo
              detectarlo antes de mover. Sin puzzles de composición irreales.
            </p>
          </div>
        </section>

        <section className="honesty">
          <div>
            <p className="kicker">Transparencia</p>
            <h2>Qué es y qué no es el clon</h2>
          </div>
          <p>
            El clon es un motor de búsqueda propio, calibrado con la profundidad de cálculo y la tasa
            de error que medimos en tus partidas. Su apertura es literalmente tuya. No es una red
            neuronal que te imita al 100%, y no promete un Elo exacto: promete Castigar los mismos
            patrones que tú fallas, que es lo que necesitas para mejorar.
          </p>
        </section>
      </main>

      <footer className="landing-footer">
        <span className="brand small">
          <span className="brand-mark">♞</span> Gambito<i>.</i>
        </span>
        <span>Hecho para jugadores de club que quieren subir de nivel con datos, no con promesas.</span>
      </footer>
    </div>
  );
}

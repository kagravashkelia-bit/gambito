import { Badge, Card, ScoreBar, SectionHead, Stat, barWidthClass } from '../components/Bits';
import { Radar } from '../components/Radar';
import type { Progress, StyleProfile } from '../lib/types';

export type View = 'dashboard' | 'clone' | 'tactics' | 'lessons' | 'progress';

interface PlanItem {
  tag: string;
  title: string;
  text: string;
  view: View;
  cta: string;
}

function buildPlan(p: StyleProfile): PlanItem[] {
  const plan: PlanItem[] = [];
  if (p.blunderPerGame >= 2 || p.scores.tactics < 62) {
    plan.push({
      tag: 'Punto débil nº1',
      title: 'Deja de regalar piezas',
      text: `Detectamos ${p.blunderPerGame} regalos de material por partida. Entrena colgadas, clavadas y jaques descubiertos con posiciones de tu rango.`,
      view: 'tactics',
      cta: 'Entrenar táctica',
    });
  }
  if (p.scores.opening < 60) {
    plan.push({
      tag: 'Repertorio',
      title: 'Una apertura, un plan',
                  text: `Fija una línea principal y aprende su plan antes de memorizar variantes. Tu repartido actual: ${p.openings.slice(0, 3).map((o) => o.name).join(' · ') || 'varias aperturas'}.`,
      view: 'lessons',
      cta: 'Ver lecciones',
    });
  }
  if (p.scores.endgame < 60) {
    plan.push({
      tag: 'Finales',
      title: 'Convierte los finales igualados',
      text: `Tus partidas duran ${p.avgGameLength} jugadas de media. Aprende rey activo, oposición y mates básicos.`,
      view: 'lessons',
      cta: 'Técnica de finales',
    });
  }
  if (plan.length < 3) {
    plan.push({
      tag: 'Transferencia',
      title: 'Juega contra tu propio clon',
      text: 'El clon abre con tu repertorio, calcula a tu profundidad y falla a tu ritmo. Si le ganas, ya sabes corregir tu juego.',
      view: 'clone',
      cta: 'Jugar contra el clon',
    });
  }
  return plan.slice(0, 3);
}

export function Dashboard({
  profile,
  progress,
  onNavigate,
  onChangeAccount,
}: {
  profile: StyleProfile;
  progress: Progress;
  onNavigate: (v: View) => void;
  onChangeAccount: () => void;
}) {
  const plan = buildPlan(profile);
  const winRate = Math.round((profile.wins / Math.max(1, profile.gamesAnalyzed)) * 100);
  const label = profile.platform === 'lichess' ? 'Lichess' : 'Chess.com';

  return (
    <div className="view dashboard">
      <div className="profile-head">
        <div>
          <p className="kicker">ADN de ajedrez · {label}</p>
          <h1>
            {profile.displayName}
            {profile.source === 'demo' && <span className="demo-tag"> demo</span>}
          </h1>
          <div className="head-badges">
            <Badge tone="accent">{profile.rating} Elo</Badge>
            {profile.labels.map((l) => (
              <Badge key={l}>{l}</Badge>
            ))}
          </div>
        </div>
        <div className="head-actions">
          <button className="btn ghost" onClick={onChangeAccount}>
            Cambiar cuenta
          </button>
          <button className="btn primary" onClick={() => onNavigate('clone')}>
            Jugar contra mi clon
          </button>
        </div>
      </div>

      <div className="dash-grid">
        <Card className="radar-card">
          <div className="card-title">
            <span>Perfil de estilo</span>
            <span className="mono muted">{profile.gamesAnalyzed} partidas</span>
          </div>
          <Radar scores={profile.scores} />
          <div className="radar-scores">
            <ScoreBar label="Ataque" value={profile.scores.aggression} />
            <ScoreBar label="Táctica" value={profile.scores.tactics} />
            <ScoreBar label="Solidez" value={profile.scores.solidity} />
          </div>
        </Card>

        <div className="dash-right">
          <Card className="summary-card">
            <div className="card-title">
              <span>Lectura rápida</span>
              <Badge tone="accent">estimación real</Badge>
            </div>
            <p className="summary-text">{profile.summary}</p>
            <div className="quirk-list">
              {profile.quirks.map((q) => (
                <div className="quirk" key={q}>
                  <span className="quirk-dot" />
                  {q}
                </div>
              ))}
            </div>
          </Card>

          <div className="stat-grid">
            <Stat label="Precisión aprox." value={`${profile.accuracyApprox}%`} hint="sin colgar piezas" />
            <Stat label="Regalos / partida" value={profile.blunderPerGame} hint="material ≥ 3" />
            <Stat label="Enroca" value={`${profile.castlingRate}%`} hint="de sus partidas" />
            <Stat label="Duración media" value={`${profile.avgGameLength}`} hint="jugadas" />
            <Stat label="Jaques" value={`${profile.checkRate}%`} hint="de sus jugadas" />
            <Stat label="Victorias" value={`${winRate}%`} hint={`${profile.wins}V · ${profile.draws}E · ${profile.losses}D`} />
          </div>
        </div>
      </div>

      <div className="two-col">
        <Card>
          <div className="card-title">
            <span>Tu repertorio real</span>
            <span className="mono muted">primeras 8 jugadas</span>
          </div>
          {profile.openings.length ? (
            <div className="openings">
              {profile.openings.map((o) => {
                const total = Math.max(1, o.wins + o.draws + o.losses);
                const score = (o.wins + o.draws * 0.5) / total;
                return (
                  <div className="opening-row" key={o.san + o.color}>
                    <div className="opening-info">
                      <strong>{o.name}</strong>
                      <span className="mono muted">
                        {o.color === 'w' ? 'blancas' : 'negras'} · {o.san} · {o.count} {o.count === 1 ? 'vez' : 'veces'}
                      </span>
                    </div>
                    <div className="opening-bar">
                      <div className="bar">
                        <div className={`bar-fill ${barWidthClass(Math.max(6, score * 100))}`} />
                      </div>
                      <span className="mono">{Math.round(score * 100)}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="muted">Sin aperturas repetidas suficientes. Juega más partidas.</p>
          )}
          <button className="text-link" onClick={() => onNavigate('lessons')}>
            Estudiar tu apertura →
          </button>
        </Card>

        <Card>
          <div className="card-title">
            <span>Tu plan</span>
            <span className="mono muted">ordenado por puntos perdidos</span>
          </div>
          <div className="plan-list">
            {plan.map((item, i) => (
              <div className="plan-item" key={item.title}>
                <span className="plan-index">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <span className="plan-tag">{item.tag}</span>
                  <strong>{item.title}</strong>
                  <p>{item.text}</p>
                  <button className="text-link" onClick={() => onNavigate(item.view)}>
                    {item.cta} →
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <SectionHead kicker="Hoy" title="Tu sesión de 20 minutos" />
      <div className="session-grid">
        <button className="session-card" onClick={() => onNavigate('tactics')}>
          <span className="session-icon">♞</span>
          <span>
            <strong>Táctica de tu rango</strong>
            <span>
              {progress.tacticsSolved.length} resueltas · racha {progress.streak}
            </span>
          </span>
          <span className="session-arrow">→</span>
        </button>
        <button className="session-card" onClick={() => onNavigate('clone')}>
          <span className="session-icon">♛</span>
          <span>
            <strong>3 partidas contra tu clon</strong>
            <span>
              {progress.cloneGames} jugadas · {progress.cloneWins} ganadas
            </span>
          </span>
          <span className="session-arrow">→</span>
        </button>
        <button className="session-card" onClick={() => onNavigate('lessons')}>
          <span className="session-icon">♜</span>
          <span>
            <strong>Una lección de estrategia</strong>
            <span>
              {progress.lessonsDone.length} completadas
            </span>
          </span>
          <span className="session-arrow">→</span>
        </button>
      </div>
    </div>
  );
}

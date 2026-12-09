import { Badge, Card, SectionHead, Stat } from '../components/Bits';
import { MOTIF_LABEL, TACTICS } from '../lib/content';
import type { Progress, StyleProfile } from '../lib/types';

interface Props {
  profile: StyleProfile;
  progress: Progress;
}

export function ProgressView({ profile, progress }: Props) {
  const motifCount = (id: string) => TACTICS.filter((t) => t.id === id)[0];
  return (
    <div className="view">
      <SectionHead kicker="Tu evolución" title="Progreso" />
      <div className="stat-grid wide">
        <Stat label="Tácticas resueltas" value={`${progress.tacticsSolved.length}`} hint="de por vida" />
        <Stat label="Racha actual" value={progress.streak} hint={`récord ${progress.bestStreak}`} />
        <Stat label="Lecciones hechas" value={progress.lessonsDone.length} hint="estrategia y finales" />
        <Stat label="Vs tu clon" value={`${progress.cloneWins}V`} hint={`${progress.cloneDraws}E · ${progress.cloneLosses}D`} />
      </div>

      <div className="two-col">
        <Card>
          <div className="card-title"><span>Motivos dominados</span></div>
          {progress.tacticsSolved.length ? (
            <div className="chip-cloud">
              {progress.tacticsSolved.map((id) => (
                <Badge key={id} tone="accent">
                  {motifCount(id) ? (MOTIF_LABEL[motifCount(id).motif] ?? motifCount(id).motif) : id}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="muted">Resuelve tu primera táctica para ver aquí tus motivos dominados.</p>
          )}
          <div className="card-title" style={{ marginTop: 18 }}>
            <span>Pendientes de fijar</span>
          </div>
          {progress.tacticsFailed.length ? (
            <div className="chip-cloud">
              {progress.tacticsFailed.map((id) => (
                <Badge key={id} tone="warn">
                  {motifCount(id) ? (MOTIF_LABEL[motifCount(id).motif] ?? motifCount(id).motif) : id}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="muted">Nada fallado todavía. Cuando falles un motivo, lo repetiremos hasta fijarlo.</p>
          )}
        </Card>

        <Card>
          <div className="card-title"><span>Tu ADN actual</span><Badge>{profile.rating} Elo</Badge></div>
          <p className="card-text">{profile.summary}</p>
          <ul className="plain-list">
            {profile.quirks.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
          <p className="muted">
            Precisión aprox. {profile.accuracyApprox}% · {profile.blunderPerGame} regalos/partida · enroca el{' '}
            {profile.castlingRate}% de las veces.
          </p>
        </Card>
      </div>
    </div>
  );
}

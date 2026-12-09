import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Board } from '../components/Board';
import { Badge, Card, Empty, SectionHead } from '../components/Bits';
import { MOTIF_LABEL, tacticsForElo } from '../lib/content';
import { recordTactic } from '../lib/storage';
import type { StyleProfile, Tactic } from '../lib/types';

interface Props {
  profile: StyleProfile;
  solvedIds: string[];
  failedIds: string[];
  onProgress: () => void;
}

export function TacticsView({ profile, solvedIds, failedIds, onProgress }: Props) {
  const pool = useMemo(() => tacticsForElo(profile.rating), [profile.rating]);
  const [index, setIndex] = useState(0);
  const [fen, setFen] = useState(pool[0]?.fen ?? '');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [state, setState] = useState<'playing' | 'solved' | 'failed'>('playing');
  const [movesDone, setMovesDone] = useState(0);
  const chessRef = useRef(new Chess(pool[0]?.fen ?? 'startpos'));
  const tactic: Tactic | undefined = pool[index];

  useEffect(() => {
    if (!tactic) return;
    chessRef.current = new Chess(tactic.fen);
    setFen(tactic.fen);
    setFeedback(null);
    setState('playing');
    setMovesDone(0);
  }, [tactic]);

  if (!tactic) {
    return (
      <Empty title="Sin ejercicios" text="Tu rango no tiene tácticas asignadas todavía. Conecta una cuenta con más partidas." />
    );
  }

  function next() {
    setIndex((i) => (i + 1) % pool.length);
  }

  function handleMove(from: string, to: string, promotion?: string): boolean {
    if (state !== 'playing' || !tactic) return false;
    const game = chessRef.current;
    const expected = tactic.solution[movesDone];
    let playedSan = '';
    try {
      const res = game.move({ from, to, promotion: promotion ?? 'q' });
      playedSan = res.san;
    } catch {
      return false;
    }
    // Compare by SAN (strip +/# differences are not allowed, chess.js is exact)
    if (playedSan !== expected) {
      game.undo();
      setFeedback(`❌ Esa no es. Busca un ${MOTIF_LABEL[tactic.motif]?.toLowerCase() ?? 'golpe táctico'}. Pista: ${tactic.prompt}`);
      setState('failed');
      recordTactic(tactic.id, false);
      onProgress();
      return true;
    }
    const done = movesDone + 1;
    setMovesDone(done);
    setFen(game.fen());
    if (done >= tactic.solution.length) {
      setFeedback('✅ ¡Resuelto! ' + tactic.why);
      setState('solved');
      recordTactic(tactic.id, true);
      onProgress();
    } else {
      // opponent reply is the next SAN in the solution when it's their turn
      const reply = tactic.solution[done];
      try {
        game.move(reply);
        setFen(game.fen());
        setMovesDone(done + 1);
        setFeedback(`Bien. El rival respondió ${reply}. Encuentra la siguiente jugada.`);
        if (done + 1 >= tactic.solution.length) {
          setFeedback('✅ ¡Resuelto! ' + tactic.why);
          setState('solved');
          recordTactic(tactic.id, true);
          onProgress();
        }
      } catch {
        setFeedback(`Bien jugado: ${playedSan}. Sigue.`);
      }
    }
    return true;
  }

  function giveUp() {
    if (!tactic) return;
    setState('failed');
    setFeedback(`💡 Solución: ${tactic.solution.join(' ')}. ${tactic.why}`);
    recordTactic(tactic.id, false);
    onProgress();
  }

  const solvedCount = pool.filter((t) => solvedIds.includes(t.id)).length;

  return (
    <div className="view">
      <SectionHead
        kicker={`Táctica · ${MOTIF_LABEL[tactic.motif] ?? tactic.motif} · ${tactic.minElo}–${tactic.maxElo} Elo`}
        title={tactic.title}
        action={<Badge tone="accent">{solvedCount}/{pool.length} de tu rango</Badge>}
      />
      <p className="view-intro">{tactic.prompt}</p>

      <div className="game-layout">
        <div className="game-board-wrap">
          <Board fen={fen} orientation="w" onMove={handleMove} interactive={state === 'playing'} />
        </div>
        <div className="game-side">
          <Card>
            <div className="card-title">
              <span>Ejercicio {index + 1} de {pool.length}</span>
              <Badge tone={state === 'solved' ? 'accent' : state === 'failed' ? 'warn' : 'neutral'}>
                {state === 'solved' ? 'Resuelto ✓' : state === 'failed' ? 'Fallado' : 'Jugando'}
              </Badge>
            </div>
            {feedback && <p className="feedback">{feedback}</p>}
            <div className="row-actions">
              <button className="btn primary" onClick={next}>
                Siguiente ejercicio
              </button>
              {state === 'playing' && (
                <button className="btn ghost" onClick={giveUp}>
                  Ver solución
                </button>
              )}
            </div>
          </Card>

          <Card>
            <div className="card-title"><span>Por qué funciona en partidas reales</span></div>
            <p className="card-text">{tactic.why}</p>
            <p className="card-text muted"><strong>En tu rango:</strong> {tactic.realGames}</p>
          </Card>

          <Card>
            <div className="card-title"><span>Tu lista</span></div>
            <div className="tactic-list">
              {pool.map((t, i) => (
                <button
                  key={t.id}
                  className={`tactic-row ${i === index ? 'active' : ''}`}
                  onClick={() => setIndex(i)}
                >
                  <span>{t.title}</span>
                  <span className="mono muted">
                    {MOTIF_LABEL[t.motif] ?? t.motif}
                    {solvedIds.includes(t.id) ? ' ✓' : failedIds.includes(t.id) ? ' ✗' : ''}
                  </span>
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

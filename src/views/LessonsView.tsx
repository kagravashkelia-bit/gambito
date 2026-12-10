import { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { Board } from '../components/Board';
import { Badge, Card, SectionHead, barWidthClass } from '../components/Bits';
import { lessonsForElo } from '../lib/content';
import { recordLesson } from '../lib/storage';
import type { StyleProfile } from '../lib/types';

interface Props {
  profile: StyleProfile;
  doneIds: string[];
  onProgress: () => void;
}

export function LessonsView({ profile, doneIds, onProgress }: Props) {
  const lessons = useMemo(() => lessonsForElo(profile.rating), [profile.rating]);
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(0); // number of moves applied
  const lesson = lessons[index];

  const fen = useMemo(() => {
    if (!lesson) return new Chess().fen();
    const game = new Chess(lesson.fen);
    for (let i = 0; i < step; i++) {
      try {
        game.move(lesson.steps[i].san);
      } catch {
        break;
      }
    }
    return game.fen();
  }, [lesson, step]);

  if (!lesson) return null;

  const currentStep = lesson.steps[step - 1];
  const done = doneIds.includes(lesson.id);
  const finished = step >= lesson.steps.length;

  function advance() {
    if (finished) return;
    const next = step + 1;
    setStep(next);
    if (next >= lesson.steps.length && !done) {
      recordLesson(lesson.id);
      onProgress();
    }
  }

  function reset() {
    setStep(0);
  }

  return (
    <div className="view">
      <SectionHead
        kicker={`${lesson.category} · desde ${lesson.minElo} Elo`}
        title={lesson.title}
        action={
          <Badge tone={done ? 'accent' : 'neutral'}>{done ? 'Completada ✓' : 'En curso'}</Badge>
        }
      />
      <p className="view-intro">{lesson.intro}</p>

      <div className="game-layout">
        <div className="game-board-wrap">
          <Board fen={fen} interactive={false} />
          <div className="row-actions center">
            <button className="btn ghost" onClick={reset} disabled={step === 0}>
              ↺ Reiniciar
            </button>
            <button className="btn ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
              ← Atrás
            </button>
            <button className="btn primary" onClick={advance} disabled={finished}>
              {finished ? 'Lección terminada' : step === 0 ? 'Empezar' : 'Siguiente jugada →'}
            </button>
          </div>
        </div>

        <div className="game-side">
          <Card>
            <div className="card-title">
              <span>Paso {step} de {lesson.steps.length}</span>
              <div className="bar slim">
                <div className={`bar-fill ${barWidthClass((step / lesson.steps.length) * 100)}`} />
              </div>
            </div>
            {currentStep ? (
              <>
                <p className="step-san">{currentStep.san}</p>
                <p className="card-text">{currentStep.text}</p>
              </>
            ) : (
              <p className="card-text">Pulsa “Empezar” y sigue la línea jugada a jugada. Cada paso trae la idea, no solo la jugada.</p>
            )}
            {finished && (
              <div className="takeaway">
                <strong>Qué llevarte a tus partidas</strong>
                <p>{lesson.takeaway}</p>
              </div>
            )}
          </Card>

          <Card>
            <div className="card-title"><span>Todas las lecciones</span></div>
            <div className="tactic-list">
              {lessons.map((l, i) => (
                <button
                  key={l.id}
                  className={`tactic-row ${i === index ? 'active' : ''}`}
                  onClick={() => {
                    setIndex(i);
                    setStep(0);
                  }}
                >
                  <span>
                    {l.category} — {l.title}
                  </span>
                  <span className="mono muted">{doneIds.includes(l.id) ? '✓' : `${l.minElo}+`}</span>
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

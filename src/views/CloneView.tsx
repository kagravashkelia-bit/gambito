import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Move } from 'chess.js';
import { Board } from '../components/Board';
import { Badge, Card, SectionHead } from '../components/Bits';
import { chooseBotMove, type BotMove } from '../lib/engine';
import { recordCloneGame } from '../lib/storage';
import type { StyleProfile } from '../lib/types';

interface Props {
  profile: StyleProfile;
  onProgress: () => void;
}

export function CloneView({ profile, onProgress }: Props) {
  const [fen, setFen] = useState(() => new Chess().fen());
  const [history, setHistory] = useState<Move[]>([]);
  const [userColor, setUserColor] = useState<'w' | 'b'>('w');
  const [status, setStatus] = useState<'playing' | 'win' | 'loss' | 'draw'>('playing');
  const [botNote, setBotNote] = useState('El clon está listo. Juega tu primera jugada.');
  const [botThinking, setBotThinking] = useState(false);
  const recorded = useRef(false);
  const chessRef = useRef(new Chess());
  const moveListRef = useRef<HTMLDivElement>(null);

  const lastMove = history.length
    ? { from: history[history.length - 1].from, to: history[history.length - 1].to }
    : null;

  const pairs = useMemo(() => {
    const out: Array<{ n: number; w?: string; b?: string }> = [];
    history.forEach((m, i) => {
      if (i % 2 === 0) out.push({ n: i / 2 + 1, w: m.san });
      else out[out.length - 1].b = m.san;
    });
    return out;
  }, [history]);

  useEffect(() => {
    moveListRef.current?.scrollTo({ top: moveListRef.current.scrollHeight });
  }, [history]);

  function makeBotMove(game: Chess) {
    const sanHistory = game.history();
    const move: BotMove | null = chooseBotMove(profile, game.fen(), sanHistory);
    if (!move) return;
    try {
      const res = game.move(move.san);
      setHistory(game.history({ verbose: true }));
      setFen(game.fen());
      setBotNote(
        move.fromBook
          ? `📖 ${move.comment}`
          : move.quality === 'error'
            ? `⚠️ ${move.comment} Jugó ${move.san}.`
            : `${move.comment} Jugó ${move.san}.`,
      );
      void res;
    } catch {
      setBotNote('El clon no encontró jugada legal.');
    }
    setBotThinking(false);
    checkEnd(game);
  }

  function checkEnd(game: Chess) {
    if (!game.isGameOver()) return;
    let result: 'win' | 'draw' | 'loss' = 'draw';
    if (game.isCheckmate()) result = game.turn() === userColorRef.current ? 'loss' : 'win';
    setStatus(result);
    if (!recorded.current) {
      recorded.current = true;
      recordCloneGame(result);
      onProgress();
    }
  }

  const userColorRef = useRef(userColor);
  useEffect(() => {
    userColorRef.current = userColor;
  }, [userColor]);

  function handleMove(from: string, to: string, promotion?: string): boolean {
    if (status !== 'playing' || botThinking) return false;
    const game = chessRef.current;
    if (game.turn() !== userColor) return false;
    try {
      game.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      return false;
    }
    setHistory(game.history({ verbose: true }));
    setFen(game.fen());
    setBotNote('Tu jugada está en el tablero. El clon piensa…');
    if (checkEndMaybe(game)) return true;
    setBotThinking(true);
    window.setTimeout(() => makeBotMove(game), 450);
    return true;
  }

  function checkEndMaybe(game: Chess): boolean {
    if (!game.isGameOver()) return false;
    checkEnd(game);
    return true;
  }

  function newGame(color: 'w' | 'b') {
    const game = new Chess();
    chessRef.current = game;
    setFen(game.fen());
    setHistory([]);
    setUserColor(color);
    recorded.current = false;
    setStatus('playing');
    setBotThinking(false);
    if (color === 'b') {
      setBotNote('Juegas con negras. El clon mueve primero con tu estilo…');
      setBotThinking(true);
      window.setTimeout(() => makeBotMove(game), 500);
    } else {
      setBotNote('Partida nueva con blancas. El clon te espera.');
    }
  }

  function resign() {
    if (status !== 'playing') return;
    setStatus('loss');
    if (!recorded.current) {
      recorded.current = true;
      recordCloneGame('loss');
      onProgress();
    }
    setBotThinking(false);
    setBotNote('Te rendiste. El clon gana esta vez: estudia dónde te superó.');
  }

  const statusText =
    status === 'win'
      ? '¡Victoria! Has batido a tu propio estilo.'
      : status === 'loss'
        ? 'Derrota contra tu clon.'
        : status === 'draw'
          ? 'Tablas contra tu clon.'
          : botThinking
            ? 'El clon está pensando…'
            : 'Tu turno';

  return (
    <div className="view">
      <SectionHead
        kicker="Clon personal"
        title={`Contra tu clon (${profile.rating} Elo)`}
        action={
          <div className="row-actions">
            <button className="btn ghost" onClick={() => newGame('w')}>
              Nueva con blancas
            </button>
            <button className="btn ghost" onClick={() => newGame('b')}>
              Nueva con negras
            </button>
            <button className="btn danger" onClick={resign} disabled={status !== 'playing'}>
              Rendirse
            </button>
          </div>
        }
      />
      <p className="view-intro">
        El clon juega con tu repertorio de apertura, calcula a la profundidad propia de tu Elo ({profile.rating}) y
        comete errores con la frecuencia que medimos en tus partidas (<strong>{profile.blunderPerGame}</strong> regalos
        por partida). Ganarle significa que ya sabes castigar tus propias manías.
      </p>

      <div className="game-layout">
        <div className="game-board-wrap">
          <div className="player-bar">
            <span className="player-avatar bot">♞</span>
            <div>
              <strong>Tu clon — “{profile.displayName}”</strong>
              <span>{profile.labels.join(' · ') || 'Estilo personal'}</span>
            </div>
            <Badge tone={status === 'win' ? 'warn' : 'accent'}>{statusText}</Badge>
          </div>
          <Board fen={fen} orientation={userColor} onMove={handleMove} lastMove={lastMove} interactive={status === 'playing' && !botThinking} />
          <div className="player-bar">
            <span className="player-avatar you">♟</span>
            <div>
              <strong>Tú ({userColor === 'w' ? 'blancas' : 'negras'})</strong>
              <span>{profile.rating} Elo · {profile.gamesAnalyzed} partidas analizadas</span>
            </div>
          </div>
        </div>

        <div className="game-side">
          <Card>
            <div className="card-title">
              <span>Qué piensa el clon</span>
              <Badge>{botThinking ? 'pensando…' : 'en vivo'}</Badge>
            </div>
            <p className="bot-note">{botNote}</p>
            <div className="mini-stats">
              <span>Ataque {profile.scores.aggression}</span>
              <span>Táctica {profile.scores.tactics}</span>
              <span>Solidez {profile.scores.solidity}</span>
            </div>
          </Card>

          <Card className="moves-card">
            <div className="card-title">
              <span>Partida</span>
              <span className="mono muted">{history.length} jugadas</span>
            </div>
            <div className="move-list" ref={moveListRef}>
              {pairs.length ? (
                pairs.map((p) => (
                  <div className="move-row" key={p.n}>
                    <span className="move-n">{p.n}.</span>
                    <span className="move-san w">{p.w}</span>
                    <span className="move-san b">{p.b ?? ''}</span>
                  </div>
                ))
              ) : (
                <p className="muted">Aún no hay jugadas. Mueve una pieza para empezar.</p>
              )}
            </div>
            {status !== 'playing' && (
              <div className="game-result">
                <strong>
                  {status === 'win' ? '🏆 Victoria' : status === 'draw' ? '🤝 Tablas' : '⚔️ Derrota'}
                </strong>
                <button className="btn primary" onClick={() => newGame(userColor)}>
                  Revancha
                </button>
              </div>
            )}
          </Card>

          <Card>
            <div className="card-title">
              <span>Tus manías que explotará</span>
            </div>
            <ul className="plain-list">
              {profile.quirks.slice(0, 3).map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

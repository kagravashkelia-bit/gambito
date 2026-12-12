import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Color } from '../lib/types';

const FILES = 'abcdefgh';
// Glifo relleno para ambos colores: el color (marfil/negro) y el contorno
// los pone CSS (.piece-w/.piece-b), asi las blancas no se lavan sobre
// las casillas claras. Igual que GLYPH en js/board.js.
const GLYPH: Record<string, string> = {
  p: '♟',
  n: '♞',
  b: '♝',
  r: '♜',
  q: '♛',
  k: '♚',
};
const glyphFor = (_color: string, type: string) => GLYPH[type];

interface Props {
  fen: string;
  orientation?: Color;
  onMove?: (from: string, to: string, promotion?: string) => boolean | void;
  lastMove?: { from: string; to: string } | null;
  interactive?: boolean;
  size?: 'normal' | 'large';
}

export function Board({ fen, orientation = 'w', onMove, lastMove, interactive = true }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(null);
  const dragging = useRef<string | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  useEffect(() => {
    setSelected(null);
    setPendingPromotion(null);
  }, [fen]);

  /* El overlay de coronación ya no depende de clics en divs: Escape lo
     cancela por teclado (S4370: elementos interactivos no nativos). */
  useEffect(() => {
    if (!pendingPromotion) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingPromotion(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingPromotion]);

  const board = chess.board();
  const turn = chess.turn();
  const inCheck = chess.isCheck();
  const kingSquare = useMemo(() => {
    if (!inCheck) return null;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = board[r][f];
        if (p && p.type === 'k' && p.color === turn) return `${FILES[f]}${8 - r}`;
      }
    }
    return null;
  }, [board, inCheck, turn]);

  const targets = useMemo(() => {
    if (!selected) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    for (const m of chess.moves({ verbose: true, square: selected as never })) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, selected]);

  function attempt(from: string, to: string) {
    if (!interactive || !onMove) return;
    const options = chess.moves({ verbose: true, square: from as never }).filter((m) => m.to === to);
    if (!options.length) return;
    if (options.some((m) => m.promotion)) {
      setPendingPromotion({ from, to });
      return;
    }
    if (onMove(from, to) !== false) setSelected(null);
  }

  function handleClick(square: string) {
    if (!interactive) return;
    const piece = chess.get(square as never);
    if (selected && targets.has(square)) {
      attempt(selected, square);
      return;
    }
    if (piece && piece.color === turn) {
      setSelected(square === selected ? null : square);
      return;
    }
    setSelected(null);
  }

  const files = orientation === 'w' ? [...FILES] : [...FILES].reverse();
  const ranks = orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];

  return (
    <div className="board-shell">
      <div className={`board board-${orientation}`}>
        {ranks.map((rank) =>
          files.map((file) => {
            const square = `${file}${rank}`;
            const piece = chess.get(square as never);
            const dark = (FILES.indexOf(file) + rank) % 2 === 0;
            const isSelected = selected === square;
            const isTarget = targets.has(square);
            const isCapture = targets.get(square);
            const isLast = lastMove && (lastMove.from === square || lastMove.to === square);
            const isKingCheck = kingSquare === square;
            return (
              <div
                key={square}
                className={[
                  'square',
                  dark ? 'dark' : 'light',
                  isSelected ? 'selected' : '',
                  isLast ? 'last' : '',
                  isKingCheck ? 'check' : '',
                  isTarget ? 'target' : '',
                  isCapture ? 'target-capture' : '',
                ].join(' ')}
                onClick={() => handleClick(square)}
                onDragOver={(e) => {
                  if (targets.has(square)) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragging.current) attempt(dragging.current, square);
                  dragging.current = null;
                }}
                role="button"
                tabIndex={-1}
                aria-label={`${square}${piece ? ` ${piece.color === 'w' ? 'blancas' : 'negras'} ${piece.type}` : ''}`}
              >
                {file === files[0] && <span className="coord coord-rank">{rank}</span>}
                {rank === (orientation === 'w' ? 1 : 8) && <span className="coord coord-file">{file}</span>}
                {piece && (
                  <span
                    className={`piece piece-${piece.color}`}
                    draggable={interactive && piece.color === turn}
                    onDragStart={() => {
                      if (piece.color !== turn) return;
                      dragging.current = square;
                      setSelected(square);
                    }}
                    onDragEnd={() => {
                      dragging.current = null;
                    }}
                  >
                    {glyphFor(piece.color, piece.type)}
                  </span>
                )}
                {isTarget && !isCapture && <span className="dot" />}
              </div>
            );
          }),
        )}
        {pendingPromotion && (
          <div className="promo-overlay">
            <div className="promo-card" role="dialog" aria-modal="true" aria-label="Elige pieza de coronación">
              <p>Elige pieza</p>
              <div className="promo-options">
                {['q', 'r', 'b', 'n'].map((p) => (
                  <button
                    type="button"
                    key={p}
                    autoFocus={p === 'q'}
                    aria-label={`Coronar como ${p}`}
                    onClick={() => {
                      onMove?.(pendingPromotion.from, pendingPromotion.to, p);
                      setPendingPromotion(null);
                      setSelected(null);
                    }}
                  >
                    <span className={`piece piece-${turn}`}>{glyphFor(turn, p)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

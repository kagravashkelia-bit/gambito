import type { StyleScores } from '../lib/types';

const AXES: Array<{ key: keyof StyleScores; label: string }> = [
  { key: 'aggression', label: 'Ataque' },
  { key: 'tactics', label: 'Táctica' },
  { key: 'opening', label: 'Apertura' },
  { key: 'endgame', label: 'Finales' },
  { key: 'solidity', label: 'Solidez' },
  { key: 'risk', label: 'Riesgo' },
];

export function Radar({ scores, size = 300 }: { scores: StyleScores; size?: number }) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.29;
  const angle = (i: number) => (Math.PI * 2 * i) / AXES.length - Math.PI / 2;

  const point = (i: number, value: number) => {
    const r = (value / 100) * radius;
    return [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r];
  };

  const polygon = AXES.map((a, i) => point(i, scores[a.key]).join(',')).join(' ');
  const rings = [25, 50, 75, 100];

  return (
    // viewBox con margen lateral: sin el, la etiqueta derecha (Apertura) se recortaba.
    <svg viewBox={`-16 -8 ${size + 32} ${size + 16}`} className="radar" role="img" aria-label="Perfil de estilo">
      {rings.map((r) => (
        <polygon
          key={r}
          points={AXES.map((_, i) => {
            const a = angle(i);
            return `${cx + Math.cos(a) * ((r / 100) * radius)},${cy + Math.sin(a) * ((r / 100) * radius)}`;
          }).join(' ')}
          className="radar-ring"
        />
      ))}
      {AXES.map((_, i) => {
        const a = angle(i);
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={cx + Math.cos(a) * radius}
            y2={cy + Math.sin(a) * radius}
            className="radar-spoke"
          />
        );
      })}
      <polygon points={polygon} className="radar-area" />
      {AXES.map((a, i) => {
        const [x, y] = point(i, scores[a.key]);
        return <circle key={a.key} cx={x} cy={y} r={3.4} className="radar-dot" />;
      })}
      {AXES.map((a, i) => {
        const ang = angle(i);
        const lx = cx + Math.cos(ang) * (radius + 24);
        const ly = cy + Math.sin(ang) * (radius + 22);
        return (
          <text
            key={a.key}
            x={lx}
            y={ly}
            className="radar-label"
            textAnchor={Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end'}
            dominantBaseline="middle"
          >
            {a.label}
          </text>
        );
      })}
    </svg>
  );
}

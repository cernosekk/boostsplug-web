import { useState, type PointerEvent } from 'react';
import { formatDayKey, formatLongDayKey, money, moneyAxis, pluralize } from '../format';
import type { SeriesPoint } from '../types';

const W = 720;
const H = 236;
const PAD_L = 50;
const PAD_R = 14;
const PAD_T = 16;
const PAD_B = 30;
const INNER_W = W - PAD_L - PAD_R;
const INNER_H = H - PAD_T - PAD_B;

/**
 * Monotone cubic (PCHIP) path through the points. Unlike Catmull-Rom it never
 * overshoots between two values, so the revenue line cannot dip below zero
 * (or above the series max) before a jump.
 */
export function smoothPath(points: { x: number; y: number }[]): string {
  const count = points.length;
  if (count === 0) return '';
  if (count === 1) return `M ${points[0]!.x} ${points[0]!.y}`;

  const widths: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < count - 1; i++) {
    const dx = points[i + 1]!.x - points[i]!.x;
    widths.push(dx);
    slopes.push((points[i + 1]!.y - points[i]!.y) / dx);
  }

  const tangents: number[] = new Array<number>(count);
  tangents[0] = slopes[0]!;
  tangents[count - 1] = slopes[count - 2]!;
  for (let i = 1; i < count - 1; i++) {
    const previous = slopes[i - 1]!;
    const next = slopes[i]!;
    if (previous === 0 || next === 0 || Math.sign(previous) !== Math.sign(next)) {
      tangents[i] = 0;
      continue;
    }
    const hPrev = widths[i - 1]!;
    const hNext = widths[i]!;
    const w1 = 2 * hNext + hPrev;
    const w2 = hNext + 2 * hPrev;
    tangents[i] = (w1 + w2) / (w1 / previous + w2 / next);
  }

  let d = `M ${points[0]!.x.toFixed(2)} ${points[0]!.y.toFixed(2)}`;
  for (let i = 0; i < count - 1; i++) {
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const dx = widths[i]!;
    const c1x = p1.x + dx / 3;
    const c1y = p1.y + (tangents[i]! * dx) / 3;
    const c2x = p2.x - dx / 3;
    const c2y = p2.y - (tangents[i + 1]! * dx) / 3;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export function RevenueChart({ points }: { points: SeriesPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const count = points.length;
  const maxValue = Math.max(1, ...points.map((point) => point.revenueCents));
  const baseY = PAD_T + INNER_H;

  const coords = points.map((point, index) => {
    const x = count <= 1 ? PAD_L + INNER_W / 2 : PAD_L + (index / (count - 1)) * INNER_W;
    const y = PAD_T + INNER_H - (Math.max(0, point.revenueCents) / maxValue) * INNER_H;
    return { x, y, point };
  });

  const line = smoothPath(coords);
  const area =
    coords.length > 0
      ? `${line} L ${coords[coords.length - 1]!.x.toFixed(2)} ${baseY} L ${coords[0]!.x.toFixed(2)} ${baseY} Z`
      : '';

  const labelCount = Math.min(count, count <= 7 ? 7 : 6);
  const labelIndexes = new Set<number>();
  for (let i = 0; i < labelCount; i++) {
    labelIndexes.add(Math.round((i * (count - 1)) / Math.max(1, labelCount - 1)));
  }

  const ticks = [0, 0.5, 1];
  const totalRevenue = points.reduce((sum, point) => sum + point.revenueCents, 0);
  const totalOrders = points.reduce((sum, point) => sum + point.orders, 0);
  const hasData = points.some((point) => point.revenueCents > 0 || point.orders > 0);

  function handleMove(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const svgX = ((event.clientX - rect.left) / rect.width) * W;
    const ratio = Math.min(1, Math.max(0, (svgX - PAD_L) / INNER_W));
    setHover(Math.round(ratio * Math.max(0, count - 1)));
  }

  const hoverPoint = hover !== null && coords[hover] ? coords[hover]! : null;

  return (
    <div className="chart-wrap">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Revenue chart: ${money(totalRevenue)} across ${pluralize(totalOrders, 'paid order')}`}
        onPointerMove={handleMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="revArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6fa7ff" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#6fa7ff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((tick) => {
          const y = PAD_T + INNER_H * (1 - tick);
          return (
            <g key={tick}>
              <line x1={PAD_L} x2={W - PAD_R} y1={y} y2={y} stroke="#1c2027" strokeWidth="1" />
              <text
                x={PAD_L - 9}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10.5"
                fill="#5c5c66"
                fontFamily="Inter, sans-serif"
              >
                {moneyAxis(maxValue * tick)}
              </text>
            </g>
          );
        })}

        {hasData && area ? <path d={area} fill="url(#revArea)" /> : null}
        {hasData && line ? (
          <path d={line} fill="none" stroke="#6fa7ff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        ) : null}

        {!hasData ? (
          <text
            x={W / 2}
            y={PAD_T + INNER_H / 2 - 2}
            textAnchor="middle"
            fontSize="12.5"
            fill="#5c5c66"
            fontFamily="Inter, sans-serif"
          >
            No paid orders in this range yet
          </text>
        ) : null}

        {[...labelIndexes]
          .sort((a, b) => a - b)
          .map((index) => {
            const coord = coords[index];
            if (!coord) return null;
            return (
              <text
                key={index}
                x={coord.x}
                y={H - 8}
                textAnchor={index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle'}
                fontSize="10.5"
                fill="#5c5c66"
                fontFamily="Inter, sans-serif"
              >
                {formatDayKey(coord.point.date)}
              </text>
            );
          })}

        {hoverPoint ? (
          <g pointerEvents="none">
            <line
              x1={hoverPoint.x}
              x2={hoverPoint.x}
              y1={PAD_T}
              y2={baseY}
              stroke="#3b465a"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle cx={hoverPoint.x} cy={hoverPoint.y} r="4.8" fill="#101318" stroke="#7db1ff" strokeWidth="2.4" />
          </g>
        ) : null}
      </svg>

      {hoverPoint ? (
        <div
          className="chart-tip"
          style={{ left: `${Math.min(86, Math.max(14, (hoverPoint.x / W) * 100))}%` }}
        >
          <small>{formatLongDayKey(hoverPoint.point.date)}</small>
          <b>{money(hoverPoint.point.revenueCents)}</b>
          <small>{pluralize(hoverPoint.point.orders, 'order')}</small>
        </div>
      ) : null}
    </div>
  );
}

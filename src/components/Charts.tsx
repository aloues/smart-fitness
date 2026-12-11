// Gráficos SVG mínimos (skill dataviz): marcas finas, grid recesivo, tooltip nativo por marca, sin doble eje.
// shortcut: tooltip vía <title> (hover/long-press del navegador); usar tooltip propio si se necesita en táctil fino.

const W = 320
const H = 160
const PAD = { l: 36, r: 8, t: 8, b: 22 }
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('es-PE')
const short = (date: string) => `${+date.slice(8)}/${+date.slice(5, 7)}`

function scale(values: number[], zero: boolean) {
  let lo = zero ? 0 : Math.min(...values)
  let hi = Math.max(...values)
  if (hi === lo) {
    hi += 1
    if (!zero) lo -= 1
  }
  const pad = zero ? 0 : (hi - lo) * 0.1
  lo -= pad
  hi += pad
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - lo) / (hi - lo))
  const ticks = [lo, (lo + hi) / 2, hi]
  return { y, ticks }
}

function Grid({ ticks, y }: { ticks: number[]; y: (v: number) => number }) {
  return (
    <g className="grid" aria-hidden>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
          <text x={PAD.l - 4} y={y(t)} dy="0.32em" textAnchor="end">
            {fmt(t)}
          </text>
        </g>
      ))}
    </g>
  )
}

type Point = { date: string; value: number }

/** Registros (puntos) + tendencia (línea), con leyenda porque son 2 series. Sin `trend`, la línea une los registros. */
export function TrendChart({ label, unit, points, trend = points }: { label: string; unit: string; points: Point[]; trend?: Point[] }) {
  const all = [...points, ...trend].map((p) => p.value)
  const { y, ticks } = scale(all, false)
  const dates = [...new Set(points.map((p) => p.date))].sort()
  const x = (d: string) => PAD.l + (dates.length === 1 ? 0.5 : dates.indexOf(d) / (dates.length - 1)) * (W - PAD.l - PAD.r)
  const path = trend.map((p, i) => `${i ? 'L' : 'M'}${x(p.date)},${y(p.value)}`).join('')
  return (
    <figure className="chart">
      {trend !== points && <div className="legend small" aria-hidden>
        <span>
          <i className="sw dot c2" /> Registro
        </span>
        <span>
          <i className="sw line c1" /> Media 7 días
        </span>
      </div>}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ${points.length} registros, último ${fmt(points.at(-1)!.value)} ${unit}`}>
        <Grid ticks={ticks} y={y} />
        <path d={path} className="trend c1" />
        {points.map((p) => (
          <g key={p.date}>
            <circle cx={x(p.date)} cy={y(p.value)} r={4} className="pt c2" />
            <circle cx={x(p.date)} cy={y(p.value)} r={12} className="hit">
              <title>{`${short(p.date)}: ${fmt(p.value)} ${unit}`}</title>
            </circle>
          </g>
        ))}
        {[dates[0], dates.at(-1)!].filter((d, i, a) => a.indexOf(d) === i).map((d) => (
          <text key={d} className="axis" x={x(d)} y={H - 6} textAnchor="middle">
            {short(d)}
          </text>
        ))}
      </svg>
    </figure>
  )
}

/** Barras de una serie (sin leyenda). Base en cero. */
export function BarChart({ label, unit, bars }: { label: string; unit: string; bars: { key: string; label: string; value: number }[] }) {
  const { y, ticks } = scale(bars.map((b) => b.value), true)
  const step = (W - PAD.l - PAD.r) / bars.length
  const bw = Math.min(24, step - 6)
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}, ${bars.length} semanas`}>
        <Grid ticks={ticks} y={y} />
        {bars.map((b, i) => {
          const cx = PAD.l + step * i + step / 2
          const top = y(b.value)
          const h = y(0) - top
          return (
            <g key={b.key}>
              {h >= 8 ? (
                <path className="bar c1" d={`M${cx - bw / 2},${y(0)}V${top + 4}q0,-4 4,-4h${bw - 8}q4,0 4,4V${y(0)}Z`} />
              ) : (
                h > 0 && <rect className="bar c1" x={cx - bw / 2} y={top} width={bw} height={h} />
              )}
              <rect className="hit" x={cx - step / 2} y={PAD.t} width={step} height={H - PAD.t - PAD.b}>
                <title>{`${b.label}: ${fmt(b.value)} ${unit}`}</title>
              </rect>
              {(i === 0 || i === bars.length - 1) && (
                <text className="axis" x={cx} y={H - 6} textAnchor="middle">
                  {b.label}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </figure>
  )
}

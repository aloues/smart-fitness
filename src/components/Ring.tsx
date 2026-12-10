import type { ReactNode } from 'react'

/** Anillo de progreso decorativo: el número siempre va escrito al lado (no depende del color). */
export function Ring({ ratio, color, size = 72, stroke = 8, children }: { ratio: number | null; color: string; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const p = ratio == null ? 0 : Math.min(1, Math.max(0, ratio))
  return (
    <span className="ring" style={{ width: size, height: size }} aria-hidden>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        {p > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c * p} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      {children && <span className="ring-center">{children}</span>}
    </span>
  )
}

import { progress } from '../domain/nutrition'

type Props = { label: string; unit: string; color: string; consumed: number; target: number | null | undefined; missing?: number }

const fmt = (n: number) => Math.round(n).toLocaleString('es-PE')

export function MacroBar({ label, unit, color, consumed, target, missing = 0 }: Props) {
  const p = progress(target, consumed)
  return (
    <div className="macro">
      <div className="macro-row">
        <span className="macro-label">
          <span className="dot" style={{ background: color }} aria-hidden />
          {label}
        </span>
        <span className="num">
          {fmt(consumed)}
          {p ? ` / ${fmt(target!)}` : ''} {unit}
        </span>
      </div>
      {p && (
        <div className="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target!} aria-valuenow={Math.round(consumed)}>
          <div style={{ width: `${p.ratio * 100}%`, background: color }} />
        </div>
      )}
      <div className="macro-note">
        {!p ? 'Sin meta' : p.excess > 0 ? `${fmt(p.excess)} ${unit} por encima de la meta` : `${fmt(p.remaining)} ${unit} restantes`}
        {missing > 0 && ` · ${missing} registro${missing > 1 ? 's' : ''} sin este dato`}
      </div>
    </div>
  )
}

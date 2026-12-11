import { muscleLevel, type MuscleSets } from '../domain/progress'
import { BACK, BODY, FRONT } from './body'

function Figure({ parts, level, title }: { parts: [string, string][]; level: (m: string) => number; title: string }) {
  const half = (
    <>
      <path d={BODY} />
      {parts.map(([m, d]) => (
        <path key={m} d={d} className={`n${level(m)}`} />
      ))}
    </>
  )
  return (
    <figure>
      <svg viewBox="12 0 76 196" aria-hidden>
        <g>{half}</g>
        <g transform="matrix(-1 0 0 1 100 0)">{half}</g>
      </svg>
      <figcaption className="muted small">{title}</figcaption>
    </figure>
  )
}

/** Cuerpo de frente y de espalda con los músculos trabajados. La lista de al lado dice lo mismo con números. */
export function BodyMap({ sets, weeks = 1 }: { sets: MuscleSets[]; weeks?: number }) {
  const level = (m: string) => {
    const s = sets.find((x) => x.muscle === m)
    return s ? muscleLevel(s, weeks) : 0
  }
  return (
    <div className="cuerpo" role="img" aria-label={`Músculos trabajados: ${sets.map((s) => s.muscle.toLowerCase()).join(', ') || 'ninguno'}`}>
      <Figure parts={FRONT} level={level} title="Frente" />
      <Figure parts={BACK} level={level} title="Espalda" />
    </div>
  )
}

export const MuscleList = ({ sets }: { sets: MuscleSets[] }) => (
  <ul className="list">
    {sets.map(({ muscle, direct, support }) => (
      <li key={muscle} className="list-row">
        <span>{muscle}</span>
        <span className="num">
          {direct > 0 && <b>{direct} {direct === 1 ? 'serie' : 'series'}</b>}
          {support > 0 && <span className="muted small">{direct > 0 ? ' y ' : ''}{support} de apoyo</span>}
        </span>
      </li>
    ))}
  </ul>
)

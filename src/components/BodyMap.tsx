import { muscleLevel, type MuscleSets } from '../domain/progress'

// Dibujo propio: media figura por vista; la otra mitad es su espejo. Cada músculo repite los nombres de data/exercises.
const ARM = 'M70 53q9-3 10 3q2 11-2 20q-6 2-8-3q-2-10 0-20z'
const FOREARM = 'M71 78q4 3 8 0q5 12 3 28l-5 1q-6-15-6-29z'
const SHOULDER = 'M65 34q14-1 16 14q-1 5-4 4q-6-3-8 0q-3-9-8-14q0-3 4-4z'
const FRONT: [string, string][] = [
  ['Trapecio', 'M55 25q2 6 11 8l-14 2q0-6 3-10z'],
  ['Hombros', SHOULDER],
  ['Pecho', 'M51 37q8-2 12 2q6 6 4 14q-8 6-16 2z'],
  ['Bíceps', ARM],
  ['Antebrazos', FOREARM],
  ['Core', 'M51 58q8 2 14-2q-1 9 0 15q1 8-1 15q-5 8-13 11z'],
  ['Aductores', 'M51 101q4 3 5 10q1 10-1 20q-4-13-4-30z'],
  ['Cuádriceps', 'M55 99q6-5 11-12q5 10 4 24q-1 16-5 28q-4 4-7-1q-1-9 0-22q0-10-3-17z'],
]
const BACK: [string, string][] = [
  ['Trapecio', 'M51 24h4q2 7 12 9q-4 4-6 12q-3 13-10 22z'],
  ['Hombros', SHOULDER],
  ['Espalda', 'M63 44q4-1 6 6q0 12-5 22q-5 5-10 8l-3-11q9-10 12-25z'],
  ['Tríceps', ARM],
  ['Antebrazos', FOREARM],
  ['Espalda baja', 'M51 72l3 10q6-2 10-6q0 7 1 12q-7 0-14 5z'],
  ['Glúteos', 'M51 95q9-7 16-3q4 10 2 19q-8 7-18 2z'],
  ['Isquios', 'M52 117q9 3 17-2q1 15-4 27q-5 4-9-1q-3-11-4-24z'],
  ['Pantorrillas', 'M57 147q5-3 9 0q4 13-1 26q-2 6-5 9q-2-5-3-10q-3-13 0-25z'],
]
// Cabeza, manos, rodillas, canillas y pies: solo completan la silueta.
const BODY = 'M50 3q10 0 9 11q-1 8-6 10h-3zM77 108l5-1q4 7 1 12q-4 1-6-3zM58 141q4 3 8 0l-1 5q-4-2-7 0zM57 148q5-2 8 0q3 14-1 33h-4q-5-16-3-33zM60 183h5q5 5 6 8q-6 2-11 0z'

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

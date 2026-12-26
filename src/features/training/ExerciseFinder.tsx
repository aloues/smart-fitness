import { useEffect, useLayoutEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useKept } from '../../lib/useKept'
import { Eye, Plus, Search } from 'lucide-react'
import { ExerciseThumb } from '../../components/ExerciseArt'
import { db, type Exercise } from '../../data/db'
import { ALIASES, MUSCLES } from '../../data/exercises'
import { HowToSheet } from './HowTo'

/** Sin tildes ni mayúsculas: «jalon» encuentra «Jalón». */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const EMPTY = { query: '', muscle: '', equipment: '', y: 0 }
/** Lo buscado y la altura de cada visita a la biblioteca, para volver al mismo sitio con «atrás». */
const visits = new Map<string, typeof EMPTY>()

/** Buscador de ejercicios con dibujo. Con onPick elige; sin él, cada fila abre la ficha. */
export function ExerciseFinder({ onPick, onCreate, like }: { onPick?: (e: Exercise) => void; onCreate: (name: string) => void; /** Se busca con qué cambiar este ejercicio. */ like?: string }) {
  const { key } = useLocation()
  const [from] = useState((!onPick && visits.get(key)) || EMPTY)
  const [query, setQuery] = useState(from.query)
  const [chosen, setMuscle] = useState(like ? null : from.muscle)
  const [equipment, setEquipment] = useState(from.equipment)
  const [seeing, setSeeing] = useState<Exercise | null>(null)
  const all = useKept('ejercicios', () => db.exercises.orderBy('name').toArray())
  // Para cambiar uno salen primero los del mismo músculo; al escribir se busca en todos.
  const muscle = chosen ?? (query ? '' : (all?.find((e) => e.id === like)?.muscle ?? ''))
  const save = () => void (!onPick && visits.set(key, { query, muscle, equipment, y: window.scrollY }))
  useEffect(save)
  const ready = !!all
  useLayoutEffect(() => {
    if (ready && from.y) window.scrollTo(0, from.y)
  }, [ready, from])
  if (!all) return <p className="muted" data-carga>Cargando…</p>

  const words = plain(query).split(/\s+/).filter(Boolean)
  const matches = all.filter((e) => {
    const text = plain(`${e.name} ${e.muscle} ${e.equipment} ${ALIASES[e.id.slice(3)] ?? ''}`)
    return (!muscle || e.muscle === muscle) && (!equipment || e.equipment === equipment) && words.every((w) => text.includes(w)) && e.id !== like
  })
  const known = [...new Set(all.map((e) => e.muscle))]
  const muscles = [...MUSCLES.filter((m) => known.includes(m)), ...known.filter((m) => !MUSCLES.includes(m)).sort()]
  const row = (e: Exercise) => (
    <>
      <ExerciseThumb id={e.id} size={150} />
      <span>
        <b>{e.name}</b>
        <span className="muted small">{e.equipment}{e.custom && ', creado por ti'}</span>
      </span>
    </>
  )

  return (
    <>
      <div className="busca">
        <label className="lupa">
          <Search size={20} aria-hidden />
          <span className="sr-only">Buscar ejercicio</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar ejercicio" enterKeyHint="search" autoComplete="off" />
        </label>
        <div className="grid2">
          <label className="field">
            <span className="sr-only">Músculo</span>
            <select className={muscle && 'puesto'} value={muscle} onChange={(e) => setMuscle(e.target.value)}>
              <option value="">Todo músculo</option>
              {muscles.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="sr-only">Equipo</span>
            <select className={equipment && 'puesto'} value={equipment} onChange={(e) => setEquipment(e.target.value)}>
              <option value="">Todo equipo</option>
              {[...new Set(all.map((e) => e.equipment))].sort().map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <p className="sr-only" role="status">
        {matches.length === 1 ? '1 ejercicio' : `${matches.length} ejercicios`}
      </p>

      {muscles.map((m) => {
        const group = matches.filter((e) => e.muscle === m)
        return (
          group.length > 0 && (
            <section key={m} className="grupo" aria-label={m}>
              <h2>{m}</h2>
              <ul className="galeria">
                {group.map((e) => (
                  <li key={e.id}>
                    {onPick ? (
                      <>
                        <button className="ej" onClick={() => onPick(e)}>
                          {row(e)}
                        </button>
                        <button className="icon-btn lleno" aria-label={`Ver cómo se hace ${e.name}`} onClick={() => setSeeing(e)}>
                          <Eye size={20} aria-hidden />
                        </button>
                      </>
                    ) : (
                      <Link className="ej" to={`/entrenar/ejercicio/${e.id}`} onClick={save}>
                        {row(e)}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )
        )
      })}

      {seeing && <HowToSheet picking id={seeing.id} name={seeing.name} onClose={() => setSeeing(null)} />}

      <section className="card">
        <p>{matches.length ? '¿No está el que buscas?' : 'No hay ejercicios con esa búsqueda.'}</p>
        <button className="btn" onClick={() => (save(), onCreate(query.trim()))}>
          <Plus size={18} aria-hidden /> {query.trim() && !matches.length ? `Crear «${query.trim()}»` : 'Crear ejercicio'}
        </button>
      </section>
    </>
  )
}

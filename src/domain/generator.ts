// Rutinas a medida (G-14): reglas fijas y explicables, sin IA. Cada día es una lista de movimientos por orden de importancia;
// para cada uno se toma el primer ejercicio que se puede hacer con el equipo elegido y que no salió ya esa semana.
import { estimateMin } from './training'
import type { RoutineItem } from '../data/db'

export type Goal = 'musculo' | 'fuerza' | 'salud'
export type Place = 'gimnasio' | 'mancuernas' | 'cuerpo'
export interface PlanAnswers {
  goal: Goal
  place: Place
  days: 2 | 3 | 4 | 5 | 6
  minutes: 30 | 45 | 60 | 75
  beginner: boolean
}

/** Candidatos por lugar, del más habitual al menos. Los ids van sin «ex-». */
const MOVES: Record<string, { main?: true; gimnasio: string[]; mancuernas: string[]; cuerpo: string[] }> = {
  rodilla: { main: true, gimnasio: ['sentadilla', 'prensa', 'sentadilla-hack'], mancuernas: ['sentadilla-bulgara', 'zancadas', 'subida-cajon'], cuerpo: ['sentadilla-bulgara', 'zancada-atras', 'zancadas'] },
  cadera: { main: true, gimnasio: ['peso-muerto-rumano', 'hip-thrust', 'rumano-manc'], mancuernas: ['rumano-manc', 'rumano-una-pierna'], cuerpo: ['puente-gluteo', 'rumano-una-pierna'] },
  empuje: { main: true, gimnasio: ['press-banca', 'press-inclinado-manc', 'press-pecho-maquina'], mancuernas: ['press-banca-manc', 'press-inclinado-manc'], cuerpo: ['flexiones', 'fondos-banco'] },
  tiron: { main: true, gimnasio: ['remo-sentado', 'remo-maquina', 'remo-barra'], mancuernas: ['remo-mancuerna', 'remo-apoyado'], cuerpo: ['remo-invertido', 'dominadas-supinas'] },
  jalon: { main: true, gimnasio: ['jalon-pecho', 'jalon-neutro', 'dominadas'], mancuernas: ['remo-apoyado', 'remo-mancuerna'], cuerpo: ['dominadas', 'dominadas-supinas'] },
  hombro: { main: true, gimnasio: ['press-hombro-manc', 'press-militar', 'press-hombro-maquina'], mancuernas: ['press-hombro-manc', 'press-arnold'], cuerpo: [] },
  lateral: { gimnasio: ['elev-laterales-polea', 'elev-laterales', 'elev-laterales-maquina'], mancuernas: ['elev-laterales', 'pajaros'], cuerpo: [] },
  pecho: { gimnasio: ['aperturas-maquina', 'cruce-poleas'], mancuernas: ['aperturas-inclinadas'], cuerpo: [] },
  posterior: { gimnasio: ['face-pull', 'aperturas-inversas'], mancuernas: ['pajaros'], cuerpo: [] },
  biceps: { gimnasio: ['curl-polea', 'curl-inclinado', 'curl-martillo'], mancuernas: ['curl-mancuernas', 'curl-martillo', 'curl-inclinado'], cuerpo: [] },
  triceps: { gimnasio: ['triceps-sobre-cabeza', 'triceps-cuerda', 'triceps-polea'], mancuernas: ['triceps-mancuerna', 'press-frances-manc'], cuerpo: ['fondos-banco'] },
  femoral: { gimnasio: ['curl-femoral-sentado', 'curl-femoral'], mancuernas: ['rumano-una-pierna'], cuerpo: ['curl-nordico'] },
  cuadriceps: { gimnasio: ['extension-cuad', 'prensa'], mancuernas: ['zancada-atras', 'subida-cajon'], cuerpo: ['zancada-atras', 'zancadas'] },
  pantorrilla: { gimnasio: ['pantorrilla', 'pantorrilla-sentado'], mancuernas: ['pantorrilla-una-pierna'], cuerpo: ['pantorrilla-una-pierna'] },
  abs: { gimnasio: ['crunch-polea', 'elev-piernas'], mancuernas: ['dead-bug', 'crunch', 'crunch-bicicleta'], cuerpo: ['dead-bug', 'crunch', 'crunch-bicicleta'] },
}

const FULL = [
  ['rodilla', 'empuje', 'tiron', 'cadera', 'lateral', 'abs', 'biceps', 'triceps'],
  ['cadera', 'jalon', 'hombro', 'rodilla', 'empuje', 'abs', 'pantorrilla', 'biceps'],
  ['rodilla', 'empuje', 'jalon', 'cadera', 'posterior', 'triceps', 'abs', 'pantorrilla'],
]
const UPPER = [
  ['empuje', 'tiron', 'hombro', 'jalon', 'lateral', 'triceps', 'biceps', 'pecho'],
  ['jalon', 'empuje', 'tiron', 'lateral', 'posterior', 'biceps', 'triceps', 'pecho'],
]
const LOWER = [
  ['rodilla', 'cadera', 'cuadriceps', 'femoral', 'pantorrilla', 'abs'],
  ['cadera', 'rodilla', 'femoral', 'cuadriceps', 'abs', 'pantorrilla'],
]
const PUSH = ['empuje', 'hombro', 'pecho', 'lateral', 'triceps', 'empuje', 'triceps']
const PULL = ['jalon', 'tiron', 'posterior', 'biceps', 'jalon', 'biceps', 'abs']

/** Días de la semana (0 = lunes) y reparto. Con menos de 4 días, cuerpo completo: así cada músculo se trabaja al menos 2 veces. */
const SPLITS: Record<PlanAnswers['days'], [weekday: number, name: string, moves: string[]][]> = {
  2: [[0, 'Cuerpo completo A', FULL[0]], [3, 'Cuerpo completo B', FULL[1]]],
  3: [[0, 'Cuerpo completo A', FULL[0]], [2, 'Cuerpo completo B', FULL[1]], [4, 'Cuerpo completo C', FULL[2]]],
  4: [[0, 'Torso A', UPPER[0]], [1, 'Pierna A', LOWER[0]], [3, 'Torso B', UPPER[1]], [4, 'Pierna B', LOWER[1]]],
  5: [[0, 'Torso', UPPER[0]], [1, 'Pierna A', LOWER[0]], [2, 'Empuje', PUSH], [4, 'Tirón', PULL], [5, 'Pierna B', LOWER[1]]],
  6: [[0, 'Empuje A', PUSH], [1, 'Tirón A', PULL], [2, 'Pierna A', LOWER[0]], [3, 'Empuje B', PUSH], [4, 'Tirón B', PULL], [5, 'Pierna B', LOWER[1]]],
}

/** Repeticiones y descanso: [principales, accesorios]. */
const DOSE: Record<Goal, [Dose, Dose]> = {
  fuerza: [{ repMin: 4, repMax: 6, restSec: 180 }, { repMin: 8, repMax: 12, restSec: 90 }],
  musculo: [{ repMin: 6, repMax: 10, restSec: 150 }, { repMin: 10, repMax: 15, restSec: 75 }],
  salud: [{ repMin: 8, repMax: 12, restSec: 90 }, { repMin: 10, repMax: 15, restSec: 60 }],
}
type Dose = Pick<RoutineItem, 'repMin' | 'repMax' | 'restSec'>
/** Sin carga externa no se puede bajar de repeticiones: se trabaja con más. */
const BODY: Dose = { repMin: 8, repMax: 20, restSec: 90 }

export interface GeneratedDay {
  name: string
  weekday: number
  items: RoutineItem[]
}

/** `exercises` aporta el equipo y si se hace por lado. */
export function generate(a: PlanAnswers, exercises: { id: string; equipment: string; perSide?: boolean }[]): GeneratedDay[] {
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const times = new Map<string, number>()
  return SPLITS[a.days].map(([weekday, name, moves]) => {
    const items: RoutineItem[] = []
    const timed = (list: RoutineItem[]) => estimateMin(list.map((i) => ({ ...i, perSide: byId.get(i.exerciseId)!.perSide })))
    for (const m of moves) {
      // El que menos haya salido en la semana; a igualdad, el primero de la lista.
      const [ex] = MOVES[m][a.place].flatMap((id) => byId.get(`ex-${id}`) ?? []).filter((e) => !items.some((i) => i.exerciseId === e.id)).sort((x, y) => (times.get(x.id) ?? 0) - (times.get(y.id) ?? 0))
      if (!ex) continue
      const dose = a.place === 'cuerpo' || ex.equipment === 'Peso corporal' ? BODY : DOSE[a.goal][MOVES[m].main ? 0 : 1]
      // Quien empieza hace menos series, deja más margen y no baja de 8 repeticiones.
      const safe = a.beginner && dose.repMin < 8 ? DOSE.salud[0] : dose
      const item = { exerciseId: ex.id, sets: a.beginner ? 2 : 3, ...safe, targetRir: a.beginner ? 3 : 2, weightKg: null }
      if (items.length >= 3 && timed([...items, item]) > a.minutes) break
      items.push(item)
      times.set(ex.id, (times.get(ex.id) ?? 0) + 1)
    }
    // Con poco tiempo, tres ejercicios con menos series rinden más que dos: se recorta desde el último.
    for (let i = items.length - 1; i >= 0 && timed(items) > a.minutes; i--) while (items[i].sets > 2 && timed(items) > a.minutes) items[i] = { ...items[i], sets: items[i].sets - 1 }
    return { name, weekday, items }
  })
}

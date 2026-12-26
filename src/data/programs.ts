import type { GeneratedDay } from '../domain/generator'
import { estimateMin } from '../domain/training'
import { toHHMM, toMin, weekday } from '../domain/schedule'
import { proposeWeek, replan, weekOf, type Days } from '../domain/week'
import { localDate, shiftDate } from '../lib/dates'
import { db, type CalendarEvent, type Routine, type RoutineItem } from './db'

const x = (id: string, sets: number, repMin: number, repMax: number, restSec: number, weightKg: number | null = null): RoutineItem => ({ exerciseId: `ex-${id}`, sets, repMin, repMax, restSec, targetRir: 2, weightKg })

/** Cinco días de entreno listos para copiar a «mis rutinas». `weekday`: 0 = lunes. `why`: qué se ajustó y por qué. */
export const PROGRAM: { id: string; name: string; weekday: number; why: string; items: RoutineItem[] }[] = [
  {
    id: 'prog5-pechito',
    name: 'Pechito',
    weekday: 0,
    why: 'La máquina de press va antes del tríceps, para que llegue descansado. De tríceps quedan dos en polea: sobre la cabeza trabaja el músculo estirado y la extensión lo remata. Las aperturas inclinadas y el press francés pasan al día de torso.',
    items: [
      x('aperturas-maquina', 3, 8, 10, 120, 45),
      x('press-inclinado-manc', 3, 8, 10, 180, 20),
      x('press-hombro-manc', 3, 8, 10, 180, 12),
      x('press-pecho-maquina', 3, 8, 12, 150),
      x('elev-laterales-polea', 3, 10, 15, 60),
      x('triceps-sobre-cabeza', 3, 10, 12, 90),
      x('triceps-polea', 2, 10, 15, 90),
    ],
  },
  {
    id: 'prog5-espalda',
    name: 'Espalda y bíceps',
    weekday: 1,
    why: 'Se añade el face pull para la parte de atrás del hombro, que los días de pecho no trabajan. El curl que sube con la palma hacia arriba y baja con la palma hacia abajo se llama Zottman.',
    items: [
      x('jalon-pecho', 3, 8, 10, 180),
      x('remo-sentado', 3, 8, 10, 180),
      x('jalon-neutro', 3, 10, 12, 120),
      x('face-pull', 3, 12, 15, 90),
      x('curl-inclinado', 3, 8, 12, 90),
      x('curl-polea', 3, 10, 12, 90),
      x('curl-zottman', 2, 10, 12, 90),
    ],
  },
  {
    id: 'prog5-pierna',
    name: 'Pierna y abs',
    weekday: 2,
    why: 'Primero los dos ejercicios más exigentes, con descansos largos. El abdomen va al final para no llegar a la sentadilla con el tronco cansado.',
    items: [
      x('sentadilla', 3, 6, 10, 180),
      x('peso-muerto-rumano', 3, 8, 10, 180),
      x('prensa', 3, 10, 12, 150),
      x('curl-femoral-sentado', 3, 10, 12, 90),
      x('pantorrilla', 3, 10, 15, 90),
      x('crunch-polea', 3, 10, 15, 60),
      x('elev-rodillas', 2, 10, 15, 60),
    ],
  },
  {
    id: 'prog5-torso',
    name: 'Torso',
    weekday: 4,
    why: 'Segunda vez en la semana para pecho, espalda, hombro y brazos. Aquí están las aperturas inclinadas y el press francés que habías empezado a hacer.',
    items: [
      x('press-banca', 3, 6, 10, 180),
      x('remo-maquina', 3, 8, 10, 150),
      x('aperturas-inclinadas', 3, 10, 12, 90),
      x('jalon-ancho', 3, 8, 12, 120),
      x('elev-laterales', 3, 12, 15, 60),
      x('press-frances', 3, 8, 12, 90),
      x('curl-martillo', 3, 8, 12, 90),
    ],
  },
  {
    id: 'prog5-gluteo',
    name: 'Glúteos, isquios y abs',
    weekday: 5,
    why: 'Segundo día de pierna, sin volver a cargar la espalda con sentadilla pesada.',
    items: [
      x('hip-thrust', 3, 8, 12, 180),
      x('sentadilla-bulgara', 3, 8, 12, 120),
      x('curl-femoral', 3, 10, 12, 90),
      x('extension-cuad', 3, 10, 15, 90),
      x('pantorrilla-sentado', 3, 12, 15, 60),
      x('elev-piernas', 3, 8, 15, 90),
    ],
  },
]

/** Las rutinas propias que salieron del programa, por día. */
export const myProgram = async () => new Map((await db.routines.toArray()).flatMap((r) => (r.program ? [[r.program, r] as const] : [])))

/**
 * Copia los días pedidos a las rutinas propias. Lo que ya está (quizá editado) no se toca. Devuelve los ids añadidos.
 * El id es nuevo cada vez: con uno fijo, otro teléfono sin conexión pisaría al sincronizar la rutina ya editada.
 */
export const addProgram = (ids: string[]) =>
  db.transaction('rw', db.routines, async () => {
    const now = Date.now()
    const mine = await myProgram()
    const added: Routine[] = PROGRAM.flatMap((p, i) =>
      // Un instante más por día: sin historial, «Entrenar» las muestra en este orden.
      ids.includes(p.id) && !mine.has(p.id) ? { id: crypto.randomUUID(), program: p.id, name: p.name, items: p.items, updatedAt: new Date(now + i).toISOString() } : [],
    )
    await db.routines.bulkAdd(added)
    return added.map((r) => r.id)
  })

/** Cada rutina en su día, todas las semanas, desde la primera fecha que cae en ese día. */
const weekly = async (list: { routine: Routine; weekday: number }[], start: string, today = localDate()): Promise<CalendarEvent[]> => {
  const sides = new Set((await db.exercises.toArray()).flatMap((e) => (e.perSide ? [e.id] : []))) // un lado a la vez tarda el doble
  return list.map(({ routine, weekday: wd }) => ({
    id: crypto.randomUUID(),
    title: routine.name,
    type: 'gym',
    startDate: shiftDate(today, (wd - weekday(today) + 7) % 7),
    start,
    end: toHHMM(Math.min(1439, toMin(start) + estimateMin(routine.items.map((i) => ({ ...i, perSide: sides.has(i.exerciseId) }))))),
    weekdays: [wd],
    until: null,
    routineId: routine.id,
    mealType: null,
    overrides: {},
    createdAt: new Date().toISOString(),
  }))
}

/** La semana de entreno: la de la agenda o, si ninguna rutina tiene día todavía, una propuesta. */
export async function myWeek() {
  const [routines, events] = await Promise.all([db.routines.toArray(), db.events.toArray()])
  const saved = weekOf(events, new Set(routines.map((r) => r.id)), localDate())
  return { set: !!saved, ...(saved ?? { days: proposeWeek(routines, (id) => PROGRAM.find((p) => p.id === id)?.weekday), start: '18:30' }) }
}

/** Pone cada rutina en su día, todas las semanas. Si hoy ya se entrenó, cambia desde mañana. Devuelve cómo deshacerlo. */
export const saveWeek = (want: Days, start: string, retime: boolean) =>
  db.transaction('rw', db.routines, db.events, db.exercises, db.sessions, async () => {
    const today = localDate()
    const [routines, events, trained] = await Promise.all([db.routines.toArray(), db.events.toArray(), db.sessions.filter((s) => s.localDate === today && s.status !== 'cancelada').count()])
    const from = trained ? shiftDate(today, 1) : today
    const fresh = await weekly(want.flatMap((id, d) => routines.filter((r) => r.id === id).map((routine) => ({ routine, weekday: d }))), start, from)
    const { put, add, remove } = replan(events, want, { from, start: retime ? start : undefined, routines: new Set(routines.map((r) => r.id)), make: (d) => fresh.find((e) => e.weekdays[0] === d)! })
    await db.events.bulkPut([...put, ...add])
    await db.events.bulkDelete(remove)
    return () =>
      db.transaction('rw', db.events, async () => {
        await db.events.bulkDelete(add.map((e) => e.id))
        await db.events.bulkPut(events.filter((e) => remove.includes(e.id) || put.some((p) => p.id === e.id)))
      })
  })

/** Guarda rutinas hechas a medida y, con `start`, las pone en la agenda. Devuelve cómo deshacerlo. */
export const addPlan = (days: GeneratedDay[], start: string | null) =>
  db.transaction('rw', db.routines, db.events, db.exercises, async () => {
    const now = Date.now()
    const list = days.map((d, i) => ({ weekday: d.weekday, routine: { id: crypto.randomUUID(), name: d.name, items: d.items, updatedAt: new Date(now + i).toISOString() } }))
    const events = start ? await weekly(list, start) : []
    await db.routines.bulkAdd(list.map((l) => l.routine))
    await db.events.bulkAdd(events)
    return () =>
      db.transaction('rw', db.routines, db.events, async () => {
        await db.routines.bulkDelete(list.map((l) => l.routine.id))
        await db.events.bulkDelete(events.map((e) => e.id))
      })
  })

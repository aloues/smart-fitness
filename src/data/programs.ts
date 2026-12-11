import { estimateMin } from '../domain/training'
import { toHHMM, toMin } from '../domain/schedule'
import { localDate } from '../lib/dates'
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

/** Copia los días pedidos a las rutinas propias. Lo que ya está (quizá editado) no se toca. Devuelve lo añadido. */
export const addProgram = (ids: string[]) =>
  db.transaction('rw', db.routines, async () => {
    const now = Date.now()
    const have = await db.routines.bulkGet(PROGRAM.map((p) => p.id))
    const added: Routine[] = PROGRAM.flatMap((p, i) =>
      // Un instante más por día: sin historial, «Entrenar» las muestra en este orden.
      ids.includes(p.id) && !have[i] ? { id: p.id, name: p.name, items: p.items, updatedAt: new Date(now + i).toISOString() } : [],
    )
    await db.routines.bulkAdd(added)
    return added.map((r) => r.id)
  })

const eventId = (id: string) => `ev-${id}`
export const scheduledProgram = async () => (await db.events.bulkGet(PROGRAM.map((p) => eventId(p.id)))).flatMap((e) => e ?? [])

/** Pone cada rutina añadida en su día, todas las semanas. Lo que ya está en la agenda no se toca. */
export const scheduleProgram = (start: string) =>
  db.transaction('rw', db.routines, db.events, async () => {
    const added: CalendarEvent[] = []
    for (const p of PROGRAM) {
      const r = await db.routines.get(p.id)
      if (!r || (await db.events.get(eventId(p.id)))) continue
      added.push({
        id: eventId(p.id),
        title: r.name,
        type: 'gym',
        startDate: localDate(),
        start,
        end: toHHMM(Math.min(1439, toMin(start) + estimateMin(r.items))),
        weekdays: [p.weekday],
        until: null,
        routineId: r.id,
        mealType: null,
        overrides: {},
        createdAt: new Date().toISOString(),
      })
    }
    await db.events.bulkAdd(added)
    return added.map((e) => e.id)
  })

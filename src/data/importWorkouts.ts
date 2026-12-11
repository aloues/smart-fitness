// Guardar el historial de Hevy o Strong como sesiones terminadas.
import type { CsvImport } from '../domain/workoutCsv'
import { db, type Exercise, type Session, type SessionItem } from './db'
import { ALIASES } from './exercises'
import { DEFAULT_ITEM } from './training'

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Ejercicio de la biblioteca → sus nombres en Hevy y Strong. Solo los que son claramente el mismo. */
export const ENGLISH: Record<string, string[]> = {
  'press-banca': ['bench press barbell'],
  'press-banca-manc': ['bench press dumbbell'],
  'press-inclinado': ['incline bench press barbell'],
  'press-inclinado-manc': ['incline bench press dumbbell'],
  'press-declinado': ['decline bench press barbell'],
  'press-banca-smith': ['bench press smith machine'],
  'press-pecho-maquina': ['chest press machine', 'chest press'],
  'aperturas-maquina': ['butterfly pec deck', 'pec deck', 'chest fly machine'],
  'cruce-poleas': ['cable fly crossovers', 'cable crossover'],
  'aperturas-inclinadas': ['incline chest fly dumbbell'],
  flexiones: ['push up'],
  fondos: ['chest dip'],
  'fondos-asistidos': ['chest dip assisted'],
  'press-militar': ['overhead press barbell'],
  'press-hombro-manc': ['shoulder press dumbbell', 'seated overhead press dumbbell', 'overhead press dumbbell'],
  'press-hombro-maquina': ['shoulder press machine plates', 'seated shoulder press machine', 'shoulder press machine'],
  'press-arnold': ['arnold press dumbbell'],
  'elev-laterales': ['lateral raise dumbbell'],
  'elev-laterales-polea': ['lateral raise cable'],
  'elev-laterales-maquina': ['lateral raise machine'],
  'elev-frontal': ['front raise dumbbell'],
  'face-pull': ['face pull', 'face pull cable'],
  'aperturas-inversas': ['rear delt reverse fly machine', 'reverse fly machine'],
  pajaros: ['rear delt reverse fly dumbbell', 'reverse fly dumbbell'],
  encogimientos: ['shrug dumbbell'],
  'encogimientos-barra': ['shrug barbell'],
  'remo-menton': ['upright row barbell'],
  dominadas: ['pull up'],
  'dominadas-asistidas': ['pull up assisted'],
  'dominadas-supinas': ['chin up'],
  'jalon-pecho': ['lat pulldown cable', 'lat pulldown machine'],
  'jalon-ancho': ['wide grip lat pulldown cable'],
  'jalon-neutro': ['lat pulldown close grip cable'],
  'remo-barra': ['bent over row barbell'],
  'remo-mancuerna': ['dumbbell row', 'bent over one arm row dumbbell'],
  'remo-sentado': ['seated cable row v grip cable', 'seated row cable'],
  'remo-maquina': ['seated row machine'],
  'remo-t': ['t bar row'],
  'remo-apoyado': ['chest supported incline row dumbbell'],
  'remo-invertido': ['inverted row', 'inverted row bodyweight'],
  'peso-muerto': ['deadlift barbell'],
  'peso-muerto-sumo': ['sumo deadlift', 'sumo deadlift barbell'],
  'peso-muerto-rumano': ['romanian deadlift barbell'],
  'rumano-manc': ['romanian deadlift dumbbell'],
  'buenos-dias': ['good morning barbell'],
  hiperextension: ['back extension hyperextension', 'back extension'],
  sentadilla: ['squat barbell'],
  'sentadilla-frontal': ['front squat', 'front squat barbell'],
  'sentadilla-hack': ['hack squat machine', 'hack squat'],
  'sentadilla-copa': ['goblet squat', 'goblet squat kettlebell'],
  'sentadilla-smith': ['squat smith machine'],
  'sentadilla-bulgara': ['bulgarian split squat'],
  zancadas: ['lunge dumbbell'],
  'zancada-atras': ['reverse lunge dumbbell'],
  'subida-cajon': ['dumbbell step up'],
  prensa: ['leg press machine', 'leg press', 'leg press horizontal machine'],
  'extension-cuad': ['leg extension machine'],
  'curl-femoral': ['lying leg curl machine'],
  'curl-femoral-sentado': ['seated leg curl machine'],
  'hip-thrust': ['hip thrust barbell'],
  'hip-thrust-smith': ['hip thrust smith machine'],
  'puente-gluteo': ['glute bridge'],
  'patada-gluteo-maquina': ['glute kickback machine'],
  abduccion: ['hip abduction machine', 'hip abductor machine'],
  aduccion: ['hip adduction machine', 'hip adductor machine'],
  'pull-through': ['cable pull through'],
  swing: ['kettlebell swing'],
  pantorrilla: ['standing calf raise machine'],
  'pantorrilla-sentado': ['seated calf raise', 'seated calf raise machine'],
  'pantorrilla-prensa': ['calf press machine', 'calf press on leg press'],
  'curl-barra': ['bicep curl barbell'],
  'curl-mancuernas': ['bicep curl dumbbell'],
  'curl-polea': ['bicep curl cable'],
  'curl-martillo': ['hammer curl dumbbell'],
  'curl-martillo-polea': ['hammer curl cable'],
  'curl-inclinado': ['seated incline curl dumbbell', 'incline curl dumbbell'],
  'curl-predicador': ['preacher curl machine'],
  'curl-concentrado': ['concentration curl'],
  'curl-zottman': ['zottman curl dumbbell'],
  'curl-invertido': ['reverse curl barbell'],
  'triceps-polea': ['triceps pushdown', 'triceps pushdown cable straight bar'],
  'triceps-cuerda': ['triceps rope pushdown'],
  'triceps-sobre-cabeza': ['overhead triceps extension cable'],
  'press-frances': ['skullcrusher barbell'],
  'press-frances-manc': ['skullcrusher dumbbell'],
  'triceps-mancuerna': ['triceps extension dumbbell'],
  'press-cerrado': ['bench press close grip barbell'],
  'patada-triceps': ['triceps kickback dumbbell'],
  'fondos-banco': ['bench dip'],
  'crunch-polea': ['cable crunch'],
  crunch: ['crunch'],
  'crunch-bicicleta': ['bicycle crunch'],
  'elev-piernas': ['hanging leg raise'],
  'elev-piernas-suelo': ['lying leg raise'],
  'rueda-abdominal': ['ab wheel'],
  'giro-ruso': ['russian twist', 'russian twist bodyweight'],
  'dead-bug': ['dead bug'],
}

/** El ejercicio que corresponde a un nombre ajeno, o undefined si no está claro: mejor preguntar que mezclar historiales. */
export function matchExercise(name: string, all: Exercise[]) {
  const key = plain(name)
  return all.find((e) => plain(e.name) === key) ?? all.find((e) => ENGLISH[e.id.slice(3)]?.includes(key)) ?? all.find((e) => ALIASES[e.id.slice(3)] === key)
}

/** Qué hacer con cada nombre del archivo: un id, `nuevo:<músculo>` u `omitir`. */
export type Choices = Record<string, string>

/** El mismo dato da el mismo id en cualquier teléfono: importar dos veces sin conexión no duplica al sincronizar. 100 es el tope de la nube. */
const stableId = (s: string) => [...`imp ${s}`].slice(0, 100).join('')

/** Claves de los entrenos que ya se trajeron. */
export const importedKeys = async () => new Set((await db.sessions.toArray()).map((s) => s.imported))

/** Guarda lo que no estaba. Devuelve cuántos entrenos entraron y cómo deshacerlo. */
export const saveWorkouts = (csv: CsvImport, choices: Choices, unit: 'kg' | 'lb') =>
  db.transaction('rw', db.sessions, db.exercises, async () => {
    const have = await importedKeys()
    const byId = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
    const made = new Map<string, Exercise>()
    const target = (name: string) => {
      const c = choices[name] ?? 'omitir'
      if (!c.startsWith('nuevo:')) return byId.get(c)
      const id = stableId(name)
      if (byId.has(id)) return byId.get(id)
      if (!made.has(name)) made.set(name, { id, name, muscle: c.slice(6) || 'Sin grupo', equipment: 'Sin especificar', incrementKg: 2.5, custom: true })
      return made.get(name)
    }
    const sessions: Session[] = []
    for (const w of csv.workouts) {
      if (have.has(w.key)) continue
      const start = new Date(`${w.date}T${w.time}`)
      const at = start.toISOString()
      const items: SessionItem[] = []
      for (const it of w.items) {
        const ex = target(it.name)
        if (!ex) continue
        const workSets = it.sets.map((s) => {
          // Un 0 es «sin peso anotado», salvo en máquina asistida: ahí significa sin ayuda.
          const kg = s.weight == null || (s.weight === 0 && !ex.assist) ? null : unit === 'lb' ? Math.round(s.weight * 45.359237) / 100 : s.weight
          return { type: s.type, weightKg: kg, reps: s.reps, rir: s.rir, completedAt: at }
        })
        // Dos nombres del archivo pueden ser el mismo ejercicio aquí: sus series van juntas.
        const prev = items.find((i) => i.exerciseId === ex.id)
        if (prev) prev.sets = prev.workSets.push(...workSets)
        else items.push({ ...DEFAULT_ITEM, targetRir: null, exerciseId: ex.id, name: ex.name, incrementKg: ex.incrementKg, perSide: ex.perSide, assist: ex.assist, sets: workSets.length, workSets, ...(it.group && { group: it.group }) })
      }
      if (!items.length) continue
      const endedAt = w.minutes ? new Date(+start + w.minutes * 6e4).toISOString() : null
      sessions.push({ id: stableId(w.key), imported: w.key, routineId: null, name: w.name, localDate: w.date, startedAt: at, endedAt, status: 'terminada', items, restEndAt: null })
    }
    const used = new Set(sessions.flatMap((s) => s.items.map((i) => i.exerciseId)))
    const fresh = [...made.values()].filter((e) => used.has(e.id))
    await db.exercises.bulkAdd(fresh)
    await db.sessions.bulkAdd(sessions)
    return {
      added: sessions.length,
      undo: () =>
        db.transaction('rw', db.sessions, db.exercises, async () => {
          await db.sessions.bulkDelete(sessions.map((s) => s.id))
          await db.exercises.bulkDelete(fresh.map((e) => e.id))
        }),
    }
  })

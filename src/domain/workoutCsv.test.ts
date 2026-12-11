import { expect, it } from 'vitest'
import { parseCsv, parseWhen, readWorkouts } from './workoutCsv'

const HEVY = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"
"Push, día 1","28 Mar 2025, 17:29","28 Mar 2025, 18:41","","Bench Press (Barbell)",,"dijo ""fácil""
y siguió",0,"warmup",20,10,,,
"Push, día 1","28 Mar 2025, 17:29","28 Mar 2025, 18:41","","Bench Press (Barbell)",,"",1,"normal",62.5,8,,,8.5
"Push, día 1","28 Mar 2025, 17:29","28 Mar 2025, 18:41","","Plank",,"",0,"normal",,,,60,
`

it('Hevy: comillas, saltos de línea, calentamiento, esfuerzo y ejercicios de tiempo', () => {
  const r = readWorkouts(HEVY)
  expect(r).toMatchObject({ app: 'Hevy', unit: 'kg', timed: ['Plank'], bad: 0 })
  expect(r.workouts).toEqual([
    {
      id: 'hevy-2025-03-28-1729-Push-día-1', name: 'Push, día 1', date: '2025-03-28', time: '17:29', minutes: 72,
      items: [{ name: 'Bench Press (Barbell)', sets: [{ type: 'calentamiento', weight: 20, reps: 10, rir: null }, { type: 'efectiva', weight: 62.5, reps: 8, rir: 2 }] }],
    },
  ])
  expect(readWorkouts(HEVY.replace('weight_kg', 'weight_lbs')).unit).toBe('lb')
})

it('Strong: coma o punto y coma, coma decimal, descansos fuera y unidad sin decir', () => {
  const r = readWorkouts(`Date;Workout Name;Duration;Exercise Name;Set Order;Weight;Reps;Distance;Seconds;Notes;Workout Notes;RPE
2023-01-15 18:30:00;Legs;1h 5m;Squat (Barbell);W;40;5;0;0;;;
2023-01-15 18:30:00;Legs;1h 5m;Squat (Barbell);1;82,5;5;0;0;;;
2023-01-15 18:30:00;Legs;1h 5m;Squat (Barbell);Rest Timer;0;0;0;120;;;
ayer;Legs;1h 5m;Squat (Barbell);2;80;5;0;0;;;`)
  expect(r).toMatchObject({ app: 'Strong', unit: null, bad: 1, timed: [] })
  expect(r.workouts[0]).toMatchObject({ date: '2023-01-15', minutes: 65, items: [{ sets: [{ type: 'calentamiento' }, { type: 'efectiva', weight: 82.5, reps: 5 }] }] })
})

it('fechas: acepta las claras y rechaza las ambiguas o imposibles', () => {
  expect(parseWhen('Mar 8, 2025, 5:09 PM')).toEqual({ date: '2025-03-08', time: '17:09' })
  expect(parseWhen('8 ene 2025, 00:05')).toEqual({ date: '2025-01-08', time: '00:05' })
  expect(parseWhen('03/04/2025 10:00')).toBeNull()
  expect(parseWhen('2025-02-31 10:00:00')).toBeNull()
  expect(parseWhen('2025-02-03')).toBeNull()
})

it('un título larguísimo no pasa de los 100 caracteres que acepta la nube', () => {
  expect([...readWorkouts(HEVY.replaceAll('Push, día 1', 'ñandú'.repeat(200))).workouts[0].id].length).toBeLessThanOrEqual(100)
})

it('rechaza archivos ajenos y cortados', () => {
  expect(() => readWorkouts('a,b\n1,2')).toThrow('Hevy')
  expect(() => parseCsv('a,"b')).toThrow('cortado')
})

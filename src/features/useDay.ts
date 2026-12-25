import { useLiveQuery } from 'dexie-react-hooks'
import { dayGoal } from '../data/agenda'
import { db } from '../data/db'
import { sum } from '../domain/nutrition'

/** Todo lo registrado un día + la meta vigente ese día. undefined mientras carga. */
export function useDay(date: string) {
  return useLiveQuery(async () => {
    const [items, water, goal] = await Promise.all([
      db.mealItems.where('localDate').equals(date).sortBy('createdAt'),
      db.waterLogs.where('localDate').equals(date).toArray(),
      dayGoal(date),
    ])
    return { items, totals: sum(items), water_ml: water.reduce((a, w) => a + w.ml, 0), goal }
  }, [date])
}

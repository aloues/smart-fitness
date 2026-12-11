import { addWater, db } from '../data/db'
import { toast } from '../components/Toast'

/** Un vaso (250 ml) con opción de deshacer. */
export async function drinkWater(date: string) {
  const id = await addWater(250, date)
  toast('250 ml de agua', () => db.waterLogs.delete(id), 'vasos de agua')
}

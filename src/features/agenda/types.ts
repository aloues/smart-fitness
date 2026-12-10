import type { EventType } from '../../data/db'

export const EVENT_TYPES: Record<EventType, string> = {
  gym: 'Gym',
  comida: 'Comida',
  agua: 'Agua',
  descanso: 'Descanso',
  trabajo: 'Trabajo',
  otro: 'Otro',
}

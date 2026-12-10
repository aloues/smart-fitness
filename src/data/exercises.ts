import type { Exercise } from './db'

// Biblioteca inicial propia (nombres comunes, sin material de terceros). El usuario agrega las suyas.
const e = (id: string, name: string, muscle: string, equipment: string, incrementKg = 2.5): Exercise => ({
  id: `ex-${id}`,
  name,
  muscle,
  equipment,
  incrementKg,
  custom: false,
})

export const SEED_EXERCISES: Exercise[] = [
  e('press-banca', 'Press de banca', 'Pecho', 'Barra'),
  e('press-inclinado-manc', 'Press inclinado con mancuernas', 'Pecho', 'Mancuernas', 2),
  e('aperturas-maquina', 'Aperturas en máquina', 'Pecho', 'Máquina', 5),
  e('fondos', 'Fondos en paralelas', 'Pecho', 'Peso corporal'),
  e('press-militar', 'Press militar', 'Hombros', 'Barra'),
  e('elev-laterales', 'Elevaciones laterales', 'Hombros', 'Mancuernas', 1),
  e('face-pull', 'Face pull', 'Hombros', 'Polea', 5),
  e('dominadas', 'Dominadas', 'Espalda', 'Peso corporal'),
  e('jalon-pecho', 'Jalón al pecho', 'Espalda', 'Polea', 5),
  e('remo-barra', 'Remo con barra', 'Espalda', 'Barra'),
  e('remo-sentado', 'Remo sentado en polea', 'Espalda', 'Polea', 5),
  e('peso-muerto', 'Peso muerto', 'Espalda baja / isquios', 'Barra', 5),
  e('sentadilla', 'Sentadilla', 'Cuádriceps', 'Barra', 5),
  e('prensa', 'Prensa de piernas', 'Cuádriceps', 'Máquina', 10),
  e('extension-cuad', 'Extensión de cuádriceps', 'Cuádriceps', 'Máquina', 5),
  e('peso-muerto-rumano', 'Peso muerto rumano', 'Isquios', 'Barra', 5),
  e('curl-femoral', 'Curl femoral', 'Isquios', 'Máquina', 5),
  e('hip-thrust', 'Hip thrust', 'Glúteos', 'Barra', 5),
  e('pantorrilla', 'Elevación de pantorrillas', 'Pantorrillas', 'Máquina', 5),
  e('curl-barra', 'Curl con barra', 'Bíceps', 'Barra'),
  e('curl-martillo', 'Curl martillo', 'Bíceps', 'Mancuernas', 2),
  e('triceps-polea', 'Extensión de tríceps en polea', 'Tríceps', 'Polea', 5),
  e('press-frances', 'Press francés', 'Tríceps', 'Barra'),
  e('plancha', 'Plancha', 'Core', 'Peso corporal'),
]

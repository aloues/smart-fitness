import { useState, type CSSProperties } from 'react'
import { Dumbbell, Pause, Play } from 'lucide-react'
import { HOWTO } from '../data/howto'

/** Solo la biblioteca inicial trae dibujo. Los ejercicios propios llevan el icono de una mancuerna. */
const art = (id: string) => (id.startsWith('ex-') && id.slice(3) in HOWTO ? `url("ejercicios/${id.slice(3)}.webp")` : null)
const mask = (image: string): CSSProperties => ({ maskImage: image, WebkitMaskImage: image })

/** Miniatura del ejercicio; con `both`, el inicio y el final juntos: se entiende el movimiento sin abrir nada. El nombre va siempre escrito al lado, por eso el dibujo no se anuncia. */
export function ExerciseThumb({ id, size = 56, both }: { id: string; size?: number; both?: boolean }) {
  const image = art(id)
  return (
    <span className={both ? 'mini-ej par' : 'mini-ej'} style={{ '--s': `${size}px` } as CSSProperties} aria-hidden>
      {image ? <i className="dib" style={mask(image)} /> : <Dumbbell size={size * 0.42} />}
      {both && image && <i className="dib fin" style={mask(image)} />}
    </span>
  )
}

/** El movimiento en grande: va del inicio al final, o se detiene para ver las dos posiciones juntas. */
export function ExerciseMove({ id, name }: { id: string; name: string }) {
  const [play, setPlay] = useState(true)
  const image = art(id)
  if (!image) return null
  return (
    <figure className={play ? 'mov anda' : 'mov'}>
      <div role="img" aria-label={`Dibujo de ${name}: las dos posiciones del movimiento`}>
        <i className="dib" style={mask(image)} />
        <i className="dib fin" style={mask(image)} />
      </div>
      <figcaption>
        <span className="muted">
          Dibujo de Everkinetic y Bryl Lim, adaptado. <a href="licencias/ejercicios.txt">CC BY-SA 4.0</a>
        </span>
        <button className="icon-btn lleno" aria-label={play ? 'Ver las dos posiciones quietas' : 'Ver el movimiento'} onClick={() => setPlay(!play)}>
          {play ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
        </button>
      </figcaption>
    </figure>
  )
}

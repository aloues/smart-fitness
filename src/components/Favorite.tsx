import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Star } from 'lucide-react'
import { findFavorite, listFavorites, saveFavorite, type FavoriteItem } from '../data/favorites'
import type { Favorite } from '../data/db'
import { scale, sum } from '../domain/nutrition'
import { fmt } from './Plate'
import { toast } from './Toast'

/** Nombre, energía y qué lleva, para reconocerla de un vistazo. */
export function FavoriteText({ fav }: { fav: Pick<Favorite, 'name' | 'items'> & { id?: string } }) {
  const { kcal } = sum(fav.items.map((i) => scale(i, i.grams)))
  return (
    <span>
      <b>{fav.name}</b>
      <br />
      <span className="muted small" id={fav.id}>
        {kcal.missing === fav.items.length ? 'kcal sin dato' : `${fmt(kcal.value)} kcal${kcal.missing ? ' o más' : ''}`}, {fav.items.map((i) => `${i.name} ${fmt(i.grams)} g`).join(', ')}
      </span>
    </span>
  )
}

/** Guarda lo que hay en un plato con un nombre, para volver a registrarlo con un toque. */
export function SaveFavorite({ items, where }: { items: FavoriteItem[]; where: string }) {
  const [name, setName] = useState<string | null>(null)
  const list = useLiveQuery(listFavorites, []) ?? []
  if (name == null)
    return (
      <button className="btn ghost" onClick={() => setName('')} aria-label={`Guardar ${where} como favorita`}>
        <Star size={18} aria-hidden /> Guardar como favorita
      </button>
    )
  const exists = !!findFavorite(list, name)
  async function save(e: FormEvent) {
    e.preventDefault()
    if (!name?.trim()) return
    try {
      toast(`Favorita guardada: ${name.trim()}`, await saveFavorite(name, items))
      setName(null)
    } catch {
      toast('No se pudo guardar la favorita. Inténtalo otra vez.')
    }
  }
  return (
    <form className="inline-edit alto" onSubmit={save}>
      <label className="field">
        Nombre de la favorita
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ej.: Mi batido" enterKeyHint="done" autoFocus />
      </label>
      <button className="btn primary" disabled={!name.trim()}>
        {exists ? 'Reemplazar' : 'Guardar'}
      </button>
      <button type="button" className="btn ghost" onClick={() => setName(null)}>
        Cancelar
      </button>
    </form>
  )
}

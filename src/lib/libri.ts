// Libri: l'elenco sta in libri.json (non cifrato). Quelli nuovi si cercano su Open Library (copertina e autore).
import { cambiaLibri, stato } from './archivio'
import { nuovoId } from './id'
import type { Libro } from './tipi'

export const NOMI_SCAFFALE: Record<Libro['scaffale'], string> = { 'sto-leggendo': 'Sto leggendo', 'da-leggere': 'Da leggere', letto: 'Letti' }

export interface Trovato {
  titolo: string
  autore: string
  anno?: number
  copertina?: string
}

export async function cercaLibri(q: string): Promise<Trovato[]> {
  const url = new URL('https://openlibrary.org/search.json')
  url.search = new URLSearchParams({ q, fields: 'title,author_name,cover_i,first_publish_year', limit: '12' }).toString()
  const r = await fetch(url)
  if (!r.ok) throw new Error('Ricerca non disponibile ora')
  const { docs } = (await r.json()) as { docs: { title: string; author_name?: string[]; cover_i?: number; first_publish_year?: number }[] }
  return docs.map((d) => ({
    titolo: d.title,
    autore: d.author_name?.slice(0, 2).join(', ') ?? '',
    anno: d.first_publish_year,
    copertina: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
  }))
}

export async function aggiungiLibro(dati: Omit<Libro, 'id' | 'aggiunto_il'>): Promise<Libro> {
  const libro: Libro = { ...dati, id: nuovoId(), aggiunto_il: new Date().toISOString() }
  await cambiaLibri((libri) => libri.push(libro))
  return libro
}

export async function spostaLibro(id: string, scaffale: Libro['scaffale']): Promise<void> {
  await cambiaLibri((libri) => {
    const l = libri.find((x) => x.id === id)
    if (!l) return
    l.scaffale = scaffale
    if (scaffale === 'letto' && !l.letto_il) l.letto_il = new Date().toISOString().slice(0, 10)
  })
}

export const libroDa = (id?: string | null) => (id ? stato.libri.find((l) => l.id === id) : undefined)
export const inLettura = () => stato.libri.filter((l) => l.scaffale === 'sto-leggendo')

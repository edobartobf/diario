// Libri: libri.json (non cifrato). Quello che stai leggendo arriva dal feed di Goodreads (Action goodreads.yml)
// oppure da «Condividi → Diario» nell'app Goodreads; in alternativa si cerca su Open Library.
import { cambiaLibri, stato } from './archivio'
import { nuovoId } from './id'
import type { Libro, Nota } from './tipi'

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
    copertina: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : undefined,
  }))
}

/** Copertina da Open Library per un libro arrivato senza (es. condiviso da Goodreads) */
export async function copertinaDi(titolo: string, autore: string): Promise<string | undefined> {
  try {
    return (await cercaLibri(`${titolo} ${autore}`.trim())).find((t) => t.copertina)?.copertina
  } catch {
    return undefined
  }
}

const uguale = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Comincia un libro (se c'è già, torna "in lettura"). */
export async function inizia(dati: { titolo: string; autore: string; copertina?: string; goodreads?: string }): Promise<Libro> {
  let risultato: Libro | undefined
  await cambiaLibri((libri) => {
    const c = libri.find((l) => (dati.goodreads && l.goodreads === dati.goodreads) || uguale(l.titolo, dati.titolo))
    if (c) {
      c.scaffale = 'sto-leggendo'
      c.copertina ??= dati.copertina
      risultato = c
    } else {
      risultato = { ...dati, id: nuovoId(), scaffale: 'sto-leggendo', aggiunto_il: new Date().toISOString() }
      libri.push(risultato)
    }
  })
  return risultato!
}

export async function finisci(id: string): Promise<void> {
  await cambiaLibri((libri) => {
    const l = libri.find((x) => x.id === id)
    if (l) {
      l.scaffale = 'letto'
      l.letto_il ??= new Date().toISOString().slice(0, 10)
    }
  })
}

export const libroDa = (id?: string | null) => (id ? stato.libri.find((l) => l.id === id) : undefined)
export const inLettura = () => stato.libri.filter((l) => l.scaffale === 'sto-leggendo').sort((a, b) => b.aggiunto_il.localeCompare(a.aggiunto_il))

/** Note di un libro, dalla più recente (senza «Cosa mi resta») */
export const noteDi = (id: string): Nota[] =>
  Object.values(stato.note)
    .filter((n) => n.libro === id && !n.conclusiva)
    .sort((a, b) => b.creata_il.localeCompare(a.creata_il))

/** «Cosa mi resta»: l'ultima nota conclusiva del libro */
export const restaDi = (id: string): Nota | undefined =>
  Object.values(stato.note)
    .filter((n) => n.libro === id && n.conclusiva)
    .sort((a, b) => b.creata_il.localeCompare(a.creata_il))[0]

/** Libri finiti su cui hai scritto qualcosa, dal più recente */
export const letti = () =>
  stato.libri
    .filter((l) => l.scaffale === 'letto' && Object.values(stato.note).some((n) => n.libro === l.id))
    .sort((a, b) => (b.letto_il ?? '').localeCompare(a.letto_il ?? ''))

/** Finiti (anche da Goodreads) senza «Cosa mi resta»: l'app lo chiede una volta */
export const daConcludere = () => letti().filter((l) => !restaDi(l.id))

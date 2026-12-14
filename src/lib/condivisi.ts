// Contenuti ricevuti dal menu "Condividi" di Android, tenuti sul telefono finché non diventano una nota.
import { createStore, del, get, set } from 'idb-keyval'
import { nuovoId } from './id'

export interface FileCondiviso {
  nome: string
  tipo: string
  dati: ArrayBuffer
}

export interface Condiviso {
  id: string
  titolo: string
  testo: string
  url: string
  file: FileCondiviso[]
}

// archivio proprio: le altre app su edobartobf.github.io usano il database predefinito di idb-keyval
const negozio = createStore('diario-condivisi', 'condivisi')
const chiave = (id: string) => `condiviso:${id}`

export async function salvaCondiviso(dati: Omit<Condiviso, 'id'>): Promise<string> {
  const id = nuovoId()
  await set(chiave(id), { ...dati, id } satisfies Condiviso, negozio)
  return id
}

export const leggiCondiviso = (id: string) => get<Condiviso>(chiave(id), negozio)
export const eliminaCondiviso = (id: string) => del(chiave(id), negozio)

/** Le app mettono spesso il link dentro il testo: restituisce il primo link e il testo senza. */
export function separaLink(url: string, testo: string): { url: string; testo: string } {
  const pulito = (s: string) => s.replace(/[),.;]+$/, '')
  if (url.trim()) return { url: pulito(url.trim()), testo: testo.trim() }
  const trovato = testo.match(/https?:\/\/[^\s<>"']+/i)
  if (!trovato) return { url: '', testo: testo.trim() }
  return { url: pulito(trovato[0]), testo: testo.replace(trovato[0], '').trim() }
}

/** Libro condiviso dall'app Goodreads: "Check out Il nome della rosa by Umberto Eco on Goodreads https://…/book/show/119073" */
export function libroGoodreads(url: string, testo: string): { titolo: string; autore: string; goodreads: string } | null {
  const id = url.match(/goodreads\.com\/(?:\w+\/)?book\/show\/(\d+)/)?.[1]
  if (!id) return null
  const pulito = testo
    .replace(/^.*?(check out|guarda|dai un'occhiata a)\s+/i, '')
    .replace(/\s+(on|su) goodreads.*$/i, '')
    .trim()
  const m = pulito.match(/^(.*)\s+(?:by|di)\s+(.*)$/i)
  return { titolo: (m?.[1] ?? pulito).replace(/^["“]|["”]$/g, '').trim(), autore: m?.[2]?.trim() ?? '', goodreads: id }
}

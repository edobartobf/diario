// Proposte di Haiku (da fare, obiettivi, regali): sotto la nota, una riga con «Aggiungi».
// Quelle non aggiunte spariscono dopo una settimana; la nota resta.
import { crea, modifica, stato } from './archivio'
import { nuovoId } from './id'
import type { Elaborazione, Lista, Proposta, TipoProposta } from './tipi'

export const NOMI_TIPO: Record<TipoProposta, string> = { da_fare: 'Da fare', obiettivo: 'Obiettivo', regalo: 'Regalo' }
const LISTA: Record<TipoProposta, Lista> = { da_fare: 'da_fare', obiettivo: 'obiettivi', regalo: 'regali' }
const SETTIMANA = 7 * 24 * 3600 * 1000

/** Proposte ancora da decidere di una nota (vuoto dopo una settimana) */
export function proposteDi(idNota: string): { indice: number; proposta: Proposta }[] {
  const el = stato.elaborazioni[idNota]
  const nota = stato.note[idNota]
  if (!el || !nota || Date.now() - Date.parse(nota.creata_il) > SETTIMANA) return []
  return el.proposte.flatMap((proposta, indice) => (proposta.stato || !LISTA[proposta.tipo] ? [] : [{ indice, proposta }]))
}

/** La decisione si segna prima nell'elaborazione (serve la rete), poi si crea la voce: niente doppioni se manca la rete. */
export async function aggiungi(el: Elaborazione, indice: number): Promise<void> {
  const p = el.proposte[indice]
  const aggiornata: Elaborazione = JSON.parse(JSON.stringify(el))
  aggiornata.proposte[indice] = { ...p, stato: 'accettata' }
  await modifica('elaborazioni', el.nota, aggiornata)
  await crea('elementi', {
    id: nuovoId(),
    lista: LISTA[p.tipo],
    testo: p.testo,
    fatto: false,
    scadenza: p.tipo === 'da_fare' ? (p.scadenza ?? undefined) : undefined,
    per_chi: p.tipo === 'regalo' ? (p.per_chi ?? 'me') : undefined,
    origine: el.nota,
    creato_il: new Date().toISOString(),
  })
}

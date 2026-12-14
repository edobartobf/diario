// Proposte di Haiku: tenerle le trasforma in voci delle liste (o in note sui libri), scartarle le toglie.
// La decisione si segna prima nell'elaborazione (serve la rete), poi si crea la voce: così niente doppioni se manca la rete.
import { crea, modifica, stato } from './archivio'
import { giornoDi, nuovoId } from './id'
import type { Elaborazione, Lista, Proposta, TipoProposta } from './tipi'

export const NOMI_TIPO: Record<TipoProposta, string> = {
  da_fare: 'Da fare',
  obiettivo: 'Obiettivo',
  regalo: 'Regalo o desiderio',
  nota_libro: 'Nota su un libro',
}
const LISTA: Record<Exclude<TipoProposta, 'nota_libro'>, Lista> = { da_fare: 'da_fare', obiettivo: 'obiettivi', regalo: 'regali' }

/** Proposte ancora da decidere, dalla più recente */
export function proposteAperte(): { el: Elaborazione; indice: number; proposta: Proposta }[] {
  return Object.values(stato.elaborazioni)
    .sort((a, b) => b.nota.localeCompare(a.nota))
    .flatMap((el) => el.proposte.map((proposta, indice) => ({ el, indice, proposta })).filter((x) => !x.proposta.stato))
}

export async function decidi(el: Elaborazione, decisioni: { indice: number; proposta: Proposta; tieni: boolean }[]): Promise<void> {
  const aggiornata: Elaborazione = JSON.parse(JSON.stringify(el))
  for (const d of decisioni) aggiornata.proposte[d.indice] = { ...d.proposta, stato: d.tieni ? 'accettata' : 'scartata' }
  await modifica('elaborazioni', el.nota, aggiornata)
  const ora = new Date().toISOString()
  for (const { proposta: p, tieni } of decisioni) {
    if (!tieni) continue
    if (p.tipo === 'nota_libro') {
      await crea('note', {
        id: nuovoId(),
        creata_il: ora,
        giorno: stato.note[el.nota]?.giorno ?? giornoDi(),
        testo: p.testo,
        media: [],
        libro: p.libro ?? undefined,
        punto: p.punto ?? undefined,
        tag: [],
        origine: el.nota,
      })
    } else {
      await crea('elementi', {
        id: nuovoId(),
        lista: LISTA[p.tipo],
        testo: p.testo,
        fatto: false,
        scadenza: p.scadenza ?? undefined,
        per_chi: p.tipo === 'regalo' ? (p.per_chi ?? undefined) : undefined,
        obiettivo: p.tipo === 'da_fare' ? (p.obiettivo ?? undefined) : undefined,
        origine: el.nota,
        creato_il: ora,
      })
    }
  }
}

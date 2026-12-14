// «Prova senza account»: repo finto nel localStorage (NON cifrato a riposo: è solo per provare), password "prova",
// due libri in lettura, uno letto con le sue note, e una finta Action che dopo un paio di secondi "trascrive" e
// propone voci con regole semplici al posto di Haiku.
import { aggiorna, crea } from './archivio'
import { apriPrivata, cifraJson, creaChiavi, decifraJson } from './cripto'
import { quandoScrive, svuotaDemo } from './demo'
import { bytesInBase64, eliminaFile, leggiFileGrezzo, scriviFile, scriviJson, shaFile } from './github'
import { impostazioni } from './impostazioni'
import { pubblica } from './sessione'
import type { Elaborazione, FileLibri, Nota, Proposta } from './tipi'

export const PASSWORD_PROVA = 'prova'
const cop = (id: number) => `https://covers.openlibrary.org/b/id/${id}-L.jpg`

export async function avviaProva(): Promise<void> {
  svuotaDemo()
  impostazioni.token = 'demo'
  impostazioni.repo = 'prova/diario'
  impostazioni.chiavi = await creaChiavi(PASSWORD_PROVA, 1000)
  const ora = new Date().toISOString()
  await scriviJson(
    'libri.json',
    {
      libri: [
        { id: 'l1', titolo: 'Il deserto dei Tartari', autore: 'Dino Buzzati', scaffale: 'sto-leggendo', copertina: cop(1048984), aggiunto_il: ora },
        { id: 'l2', titolo: 'Howling Dark', autore: 'Christopher Ruocchio', scaffale: 'sto-leggendo', copertina: cop(14672282), aggiunto_il: '2026-12-01T10:00:00Z' },
        { id: 'l3', titolo: 'Siddharta', autore: 'Hermann Hesse', scaffale: 'letto', letto_il: '2026-10-20', copertina: cop(6562535), aggiunto_il: '2026-09-01T10:00:00Z' },
      ],
    } satisfies FileLibri,
    'Libri',
  )
  const nota = (id: string, creata_il: string, testo: string, extra: Partial<Nota> = {}): Nota => ({
    id,
    creata_il,
    giorno: creata_il.slice(0, 10),
    testo,
    media: [],
    tag: [],
    ...extra,
  })
  for (const n of [
    nota('p1', '2026-10-02T21:00:00Z', 'Saper aspettare, saper pensare, saper digiunare: le tre cose che servono anche in reparto.', { libro: 'l3' }),
    nota('p2', '2026-10-09T22:10:00Z', 'Il fiume che ride: forse si impara davvero solo ascoltando.', { libro: 'l3' }),
    nota('p3', '2026-10-21T08:00:00Z', 'Che si impara ascoltando, non insegnando. Il fiume come immagine da ricordarmi quando parlo troppo.', { libro: 'l3', conclusiva: true }),
    nota('p4', '2026-12-12T22:40:00Z', 'Drogo che aspetta i Tartari per tutta la vita: mi chiedo quante cose sto aspettando anche io invece di farle.', { libro: 'l1' }),
  ])
    await crea('note', n)
}

export function agganciaFintaAction(): void {
  quandoScrive((p) => {
    const id = p.match(/^coda\/(.+)\.json$/)?.[1]
    if (id) setTimeout(() => void elabora(id, p), 2000)
  })
}

async function elabora(id: string, marcatore: string) {
  const busta = await leggiFileGrezzo(`note/${id}.bin`)
  if (!busta || !impostazioni.chiavi) return
  const nota = await decifraJson<Nota>(new Uint8Array(await busta.arrayBuffer()), await apriPrivata(impostazioni.chiavi, PASSWORD_PROVA))
  const vocale = nota.media.some((m) => m.tipo === 'audio')
  const testo = [nota.testo, vocale ? 'Devo chiamare il dentista. Vorrei imparare la lingua dei segni. Per Luca un libro di fotografia.' : '']
    .filter(Boolean)
    .join(' ')
  const el: Elaborazione = {
    nota: id,
    elaborata_il: new Date().toISOString(),
    trascrizione: vocale ? 'ehm… ' + testo : undefined,
    testo_pulito: vocale ? testo : undefined,
    tag: nota.libro ? [] : ['prova'],
    proposte: nota.libro
      ? []
      : testo.split(/(?<=[.!?])\s+/).flatMap((frase): Proposta[] => {
          if (/regal|per (\w+) un/i.test(frase)) return [{ tipo: 'regalo', testo: frase.replace(/^per \w+ /i, ''), per_chi: frase.match(/per (\w+)/i)?.[1] ?? 'me' }]
          if (/impar|vorrei|voglio/i.test(frase)) return [{ tipo: 'obiettivo', testo: frase }]
          if (/devo|comprare|chiamare|sistemare|ricordar/i.test(frase)) return [{ tipo: 'da_fare', testo: frase }]
          return []
        }),
  }
  await scriviFile(`elaborazioni/${id}.bin`, bytesInBase64(await cifraJson(el, await pubblica())), 'Elaborazione')
  const sha = await shaFile(marcatore)
  if (sha) await eliminaFile(marcatore, sha, 'Elaborata')
  await aggiorna()
}

// «Prova senza account»: repo finto nel localStorage (NON cifrato a riposo: è solo per provare), password "prova",
// e una finta Action che dopo un paio di secondi "trascrive" e propone voci con regole semplici al posto di Haiku.
import { aggiorna } from './archivio'
import { apriPrivata, cifraJson, creaChiavi, decifraJson } from './cripto'
import { eliminaFile, leggiFileGrezzo, scriviFile, scriviJson, shaFile, bytesInBase64 } from './github'
import { impostazioni } from './impostazioni'
import { quandoScrive, svuotaDemo } from './demo'
import { pubblica } from './sessione'
import type { Elaborazione, FileLibri, Nota, Proposta } from './tipi'

export const PASSWORD_PROVA = 'prova'

export async function avviaProva(): Promise<void> {
  svuotaDemo()
  impostazioni.token = 'demo'
  impostazioni.repo = 'prova/diario'
  impostazioni.chiavi = await creaChiavi(PASSWORD_PROVA, 1000)
  const oggi = new Date().toISOString()
  await scriviJson(
    'libri.json',
    {
      libri: [
        { id: 'l1', titolo: 'Il nome della rosa', autore: 'Umberto Eco', scaffale: 'sto-leggendo', aggiunto_il: oggi },
        { id: 'l2', titolo: 'Siddharta', autore: 'Hermann Hesse', scaffale: 'letto', letto_il: '2026-10-02', voto: 5, aggiunto_il: oggi },
      ],
    } satisfies FileLibri,
    'Libri',
  )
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
    trascrizione: vocale ? '(trascrizione di prova) ' + testo : undefined,
    testo_pulito: vocale ? testo : undefined,
    tag: ['prova'],
    proposte: testo.split(/(?<=[.!?])\s+/).flatMap((frase): Proposta[] => {
      if (/regal|per (\w+) un/i.test(frase)) return [{ tipo: 'regalo', testo: frase, per_chi: frase.match(/per (\w+)/i)?.[1] ?? 'me' }]
      if (/impar|vorrei|voglio/i.test(frase)) return [{ tipo: 'obiettivo', testo: frase }]
      if (/devo|comprare|chiamare|sistemare|ricordar/i.test(frase)) return [{ tipo: 'da_fare', testo: frase }]
      if (/capitolo|cap\.|pagina/i.test(frase)) return [{ tipo: 'nota_libro', testo: frase, libro: nota.libro ?? 'l1', punto: frase.match(/(cap\w*\.? ?\d+|pagina \d+)/i)?.[0] }]
      return []
    }),
  }
  await scriviFile(`elaborazioni/${id}.bin`, bytesInBase64(await cifraJson(el, await pubblica())), 'Elaborazione')
  const sha = await shaFile(marcatore)
  if (sha) await eliminaFile(marcatore, sha, 'Elaborata')
  await aggiorna()
}

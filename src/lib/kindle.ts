// Sottolineature del Kindle: il PDF «Blocco note» che l'app Kindle esporta (libro → Note e sottolineature → Esporta).
// Le frasi diventano citazioni del libro; le note scritte sul Kindle diventano note normali. Niente AI.
import { crea, stato } from './archivio'
import type { Nota } from './tipi'

export interface Sottolineatura {
  tipo: 'evidenziazione' | 'nota'
  testo: string
  /** AAAA-MM-GG, se c'è */
  giorno?: string
}
export interface BloccoNote {
  titolo: string
  autore: string
  voci: Sottolineatura[]
}

const INTESTAZIONE = /^(?:Pagina|Posizione|Page|Location)\s+\S+.*\|\s*(Evidenzia|Nota|Highlight|Note)\b/i
const MESI_IT = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']
const MESI_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const due = (n: number) => String(n).padStart(2, '0')

function data(riga: string): string | undefined {
  let m = riga.match(/^(\d{1,2}) ([a-z]{3})[a-z]*\.? (\d{4})$/i)
  if (m && MESI_IT.includes(m[2].toLowerCase())) return `${m[3]}-${due(MESI_IT.indexOf(m[2].toLowerCase()) + 1)}-${due(+m[1])}`
  m = riga.match(/^([a-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})$/i)
  if (m && MESI_EN.includes(m[1].toLowerCase())) return `${m[3]}-${due(MESI_EN.indexOf(m[1].toLowerCase()) + 1)}-${due(+m[2])}`
  return undefined
}

/** Legge le righe del PDF. null se non è un blocco note del Kindle. */
export function leggiBloccoNote(righe: string[]): BloccoNote | null {
  const r = righe.map((x) => x.trim()).filter(Boolean)
  const titolo = r.find((x) => !/^\d+$/.test(x)) ?? ''
  const autore = r[r.indexOf(titolo) + 1]?.match(/^(?:di|by)\s+(.+)$/i)?.[1] ?? ''
  const voci: Sottolineatura[] = []
  let corrente: { tipo: Sottolineatura['tipo']; righe: string[] } | null = null
  const chiudi = (giorno?: string) => {
    if (corrente?.righe.length) voci.push({ tipo: corrente.tipo, testo: corrente.righe.join(' ').replace(/\s+/g, ' '), giorno })
    corrente = null
  }
  for (const riga of r) {
    const intestazione = riga.match(INTESTAZIONE)
    if (intestazione) {
      chiudi()
      corrente = { tipo: /^(nota|note)$/i.test(intestazione[1]) ? 'nota' : 'evidenziazione', righe: [] }
    } else if (corrente && data(riga)) {
      chiudi(data(riga))
    } else if (corrente && !/^\d+$/.test(riga)) {
      // le righe di solo numero sono i numeri di pagina del PDF, anche a metà di una frase
      corrente.righe.push(riga)
    }
  }
  chiudi()
  return titolo && voci.length ? { titolo, autore, voci } : null
}

/** Righe di testo di un PDF (pdf.js si carica solo quando serve) */
export async function righePdf(file: Blob): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const righe: string[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    let y: number | null = null
    for (const it of (await (await doc.getPage(n)).getTextContent()).items) {
      if (!('str' in it)) continue
      const yy = Math.round(it.transform[5])
      if (y !== null && Math.abs(y - yy) < 2) righe[righe.length - 1] += it.str
      else righe.push(it.str)
      y = yy
    }
  }
  await doc.cleanup()
  return righe
}

/** «Il deserto dei Tartari (Oscar classici moderni Vol. 24)» → «il deserto dei tartari» */
export const titoloBase = (t: string) =>
  t
    .replace(/\s*\([^()]*\)\s*$/, '')
    .trim()
    .toLowerCase()

async function impronta(testo: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(testo)))
  return [...h.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Importa le voci sul libro. L'id viene dal testo: riesportando lo stesso libro, le frasi già importate non si ripetono. */
export async function importa(b: BloccoNote, libro: string): Promise<{ nuove: number; gia: number }> {
  let nuove = 0
  let gia = 0
  const oggi = new Date().toISOString().slice(0, 10)
  for (const [i, v] of b.voci.entries()) {
    const id = `k${await impronta(`${libro}|${v.testo}`)}`
    if (stato.note[id]) {
      gia++
      continue
    }
    const giorno = v.giorno ?? oggi
    // le note si mostrano dalla più recente: la prima frase del libro prende l'ora più tarda, così l'ordine resta quello del libro
    const s = Math.max(0, 3599 - i)
    const nota: Nota = {
      id,
      creata_il: `${giorno}T12:${due(Math.floor(s / 60))}:${due(s % 60)}.000Z`,
      giorno,
      testo: v.testo,
      media: [],
      libro,
      citazione: v.tipo === 'evidenziazione' || undefined,
      tag: [],
    }
    await crea('note', nota)
    nuove++
  }
  return { nuove, gia }
}

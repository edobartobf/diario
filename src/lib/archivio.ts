// Copia locale del repo dati e coda d'invio.
// - In IndexedDB c'è la copia CIFRATA di note, elementi ed elaborazioni: si vede offline e si scarica solo ciò che cambia.
// - A diario aperto i file si decifrano in memoria (stato.note, stato.elementi, stato.elaborazioni).
// - Le cose nuove vanno prima nella coda d'invio (IndexedDB) e poi su GitHub: un vocale registrato senza rete non si perde.
import { createStore, del, entries, get, set } from 'idb-keyval'
import { reactive, watch } from 'vue'
import { cifra, cifraJson, decifra, decifraJson, type Bytes } from './cripto'
import { bytesInBase64, ErroreGitHub, leggiAlbero, leggiBlob, leggiFileGrezzo, leggiJson, scriviFile, eliminaFile, scriviJson, shaFile } from './github'
import { nuovoId } from './id'
import { impostazioni } from './impostazioni'
import { privata, pubblica } from './sessione'
import type { Elaborazione, Elemento, FileLibri, Libro, Nota } from './tipi'

type Tipo = 'note' | 'elementi' | 'elaborazioni'
type Oggetto<T extends Tipo> = T extends 'note' ? Nota : T extends 'elementi' ? Elemento : Elaborazione
const TIPI: Tipo[] = ['note', 'elementi', 'elaborazioni']

const negozioFile = createStore('diario-file', 'file')
const negozioMedia = createStore('diario-media', 'media')
const negozioUscita = createStore('diario-uscita', 'uscita')
const negozioVari = createStore('diario-vari', 'vari')

interface FileLocale {
  /** sha su GitHub; '' = ancora nella coda d'invio */
  sha: string
  dati: Bytes
}
interface InUscita {
  percorso: string
  dati: Bytes
}

export const stato = reactive({
  note: {} as Record<string, Nota>,
  elementi: {} as Record<string, Elemento>,
  elaborazioni: {} as Record<string, Elaborazione>,
  /** id delle note che la Action deve ancora elaborare */
  inElaborazione: [] as string[],
  libri: [] as Libro[],
  daInviare: 0,
  aggiornando: false,
  errore: '',
  /** file che non si riescono a decifrare (chiave sbagliata o file rovinato) */
  illeggibili: 0,
})

const locale = new Map<string, FileLocale>()
let shaLibri: string | undefined
let etagAlbero: string | null = null

const percorso = (tipo: Tipo, id: string) => `${tipo}/${id}.bin`
function tipoDi(p: string): { tipo: Tipo; id: string } | null {
  const m = p.match(/^(note|elementi|elaborazioni)\/(.+)\.bin$/)
  return m ? { tipo: m[1] as Tipo, id: m[2] } : null
}
const chiaveLocale = (p: string) => `${impostazioni.repo}:${p}`

// --- copia in chiaro in memoria (solo a diario aperto) ---

async function metti(p: string, dati: Bytes) {
  const t = tipoDi(p)
  const k = privata.value
  if (!t || !k) return
  try {
    const oggetto = await decifraJson<Oggetto<typeof t.tipo>>(dati, k)
    ;(stato[t.tipo] as Record<string, unknown>)[t.id] = oggetto
  } catch {
    stato.illeggibili++
  }
}
function togli(p: string) {
  const t = tipoDi(p)
  if (t) delete (stato[t.tipo] as Record<string, unknown>)[t.id]
}

async function decifraTutto() {
  stato.illeggibili = 0
  const tutti = [...locale.entries()]
  for (let i = 0; i < tutti.length; i += 50) await Promise.all(tutti.slice(i, i + 50).map(([p, f]) => metti(p, f.dati)))
}
function svuotaMemoria() {
  for (const tipo of TIPI) stato[tipo] = {}
}

watch(privata, (k) => (k ? void decifraTutto() : svuotaMemoria()))

// --- avvio e aggiornamento ---

/** Carica la copia sul telefono (anche offline) */
export async function caricaLocale(): Promise<void> {
  locale.clear()
  try {
    const prefisso = `${impostazioni.repo}:`
    for (const [k, v] of await entries<string, FileLocale>(negozioFile)) {
      if (k.startsWith(prefisso)) locale.set(k.slice(prefisso.length), v)
    }
    const libri = await get<{ sha: string; libri: Libro[] }>(chiaveLocale('libri.json'), negozioVari)
    if (libri) {
      shaLibri = libri.sha
      stato.libri = libri.libri
    }
    stato.daInviare = (await entries(negozioUscita)).length
  } catch {
    /* IndexedDB non disponibile: si lavora solo online */
  }
  if (privata.value) await decifraTutto()
}

let aggiornamento: Promise<void> | null = null
/** Scarica da GitHub solo i file cambiati. Un controllo senza novità non costa niente (risposta 304). */
export function aggiorna(): Promise<void> {
  aggiornamento ??= (async () => {
    stato.aggiornando = true
    try {
      await inviaCoda()
      const albero = await leggiAlbero(etagAlbero)
      if (!albero.cambiato) return
      const remoti = new Map(albero.voci.map((v) => [v.path, v.sha]))
      const daScaricare = albero.voci.filter((v) => tipoDi(v.path) && locale.get(v.path)?.sha !== v.sha)
      for (let i = 0; i < daScaricare.length; i += 6) {
        await Promise.all(
          daScaricare.slice(i, i + 6).map(async (v) => {
            const dati = await leggiBlob(v.sha)
            locale.set(v.path, { sha: v.sha, dati })
            await set(chiaveLocale(v.path), { sha: v.sha, dati }, negozioFile).catch(() => {})
            await metti(v.path, dati)
          }),
        )
      }
      for (const [p, f] of [...locale]) {
        if (!remoti.has(p) && f.sha !== '') {
          locale.delete(p)
          await del(chiaveLocale(p), negozioFile).catch(() => {})
          togli(p)
        }
      }
      stato.inElaborazione = albero.voci.flatMap((v) => v.path.match(/^coda\/(.+)\.json$/)?.[1] ?? [])
      const sl = remoti.get('libri.json')
      if (sl && sl !== shaLibri) await ricaricaLibri()
      etagAlbero = albero.etag
      stato.errore = ''
    } catch (e) {
      stato.errore = e instanceof Error ? e.message : String(e)
    } finally {
      stato.aggiornando = false
      aggiornamento = null
    }
  })()
  return aggiornamento
}

// --- coda d'invio ---

let invio: Promise<void> | null = null
let numero = 0
async function accoda(p: string, dati: Bytes) {
  const chiave = `${String(Date.now()).padStart(15, '0')}-${String(numero++).padStart(4, '0')}`
  await set(chiave, { percorso: p, dati } satisfies InUscita, negozioUscita)
  stato.daInviare++
  void inviaCoda()
}

/** Manda su GitHub quello che è in coda, nell'ordine (prima i vocali, poi la nota, poi la richiesta di elaborazione). */
export function inviaCoda(): Promise<void> {
  invio ??= (async () => {
    try {
      for (const [chiave, voce] of await entries<string, InUscita>(negozioUscita)) {
        let sha = ''
        try {
          sha = await scriviFile(voce.percorso, bytesInBase64(voce.dati), messaggio(voce.percorso))
        } catch (e) {
          // già caricato da un invio precedente di cui non è arrivata la risposta
          if (!(e instanceof ErroreGitHub && e.stato === 422)) throw e
        }
        await del(chiave, negozioUscita)
        stato.daInviare = Math.max(0, stato.daInviare - 1)
        const f = locale.get(voce.percorso)
        if (f && sha) {
          f.sha = sha
          await set(chiaveLocale(voce.percorso), f, negozioFile).catch(() => {})
        }
      }
    } catch (e) {
      stato.errore = e instanceof ErroreGitHub && e.stato === 0 ? '' : e instanceof Error ? e.message : String(e)
    } finally {
      invio = null
    }
  })()
  return invio
}

// I messaggi dei commit sono pubblici per chi vede il repo: niente contenuto, solo il tipo di file
const messaggio = (p: string) => (p.startsWith('coda/') ? 'Da elaborare' : p.startsWith('media/') ? 'Allegato' : 'Diario')

if (typeof window !== 'undefined') {
  addEventListener('online', () => void inviaCoda())
  setInterval(() => stato.daInviare && navigator.onLine && void inviaCoda(), 30_000)
}

// --- scrivere ---

/** Crea un file nuovo: funziona anche offline e a diario chiuso */
export async function crea<T extends 'note' | 'elementi'>(tipo: T, oggetto: Oggetto<T>): Promise<void> {
  const id = (oggetto as Nota | Elemento).id
  const p = percorso(tipo, id)
  const dati = await cifraJson(oggetto, await pubblica())
  locale.set(p, { sha: '', dati })
  await set(chiaveLocale(p), { sha: '', dati }, negozioFile).catch(() => {})
  if (privata.value) (stato[tipo] as Record<string, unknown>)[id] = oggetto
  await accoda(p, dati)
}

/** Chiede alla Action di trascrivere e analizzare una nota */
export async function daElaborare(idNota: string): Promise<void> {
  stato.inElaborazione.push(idNota)
  await accoda(`coda/${idNota}.json`, new TextEncoder().encode('{}\n'))
}

/** Allegato (vocale o foto): cifrato, in coda d'invio. Restituisce il percorso nel repo. */
export async function creaMedia(dati: Bytes): Promise<string> {
  const p = `media/${nuovoId()}.bin`
  const cifrati = await cifra(dati, await pubblica())
  await set(chiaveLocale(p), cifrati, negozioMedia).catch(() => {})
  await accoda(p, cifrati)
  return p
}

/** Modifica un file esistente (serve il diario aperto e, se è già su GitHub, la rete) */
export async function modifica<T extends Tipo>(tipo: T, id: string, oggetto: Oggetto<T>): Promise<void> {
  const p = percorso(tipo, id)
  const f = locale.get(p)
  if (!f) throw new Error('Non trovato: aggiorna e riprova')
  const dati = await cifraJson(oggetto, await pubblica())
  if (f.sha === '') await inviaCoda()
  const inCoda = f.sha === '' ? (await entries<string, InUscita>(negozioUscita)).find(([, v]) => v.percorso === p) : undefined
  if (inCoda) {
    // senza rete: si sostituisce il contenuto ancora da inviare
    await set(inCoda[0], { percorso: p, dati } satisfies InUscita, negozioUscita)
  } else {
    try {
      f.sha = await scriviFile(p, bytesInBase64(dati), 'Diario', f.sha || (await shaFile(p)) || undefined)
    } catch (e) {
      if (e instanceof ErroreGitHub && e.conflitto) {
        etagAlbero = null
        void aggiorna()
        throw new Error('È cambiato nel frattempo: riprova')
      }
      throw e
    }
  }
  f.dati = dati
  await set(chiaveLocale(p), f, negozioFile).catch(() => {})
  ;(stato[tipo] as Record<string, unknown>)[id] = oggetto
}

/** Elimina un file (e, per le note, i loro allegati) */
export async function elimina(tipo: Tipo, id: string): Promise<void> {
  const p = percorso(tipo, id)
  const nota = tipo === 'note' ? stato.note[id] : undefined
  const percorsi = nota ? [p, ...nota.media.map((m) => m.percorso), `elaborazioni/${id}.bin`] : [p]
  for (const q of percorsi) {
    const inCoda = (await entries<string, InUscita>(negozioUscita)).find(([, v]) => v.percorso === q)
    if (inCoda) {
      await del(inCoda[0], negozioUscita)
      stato.daInviare = Math.max(0, stato.daInviare - 1)
    } else {
      const sha = locale.get(q)?.sha || (await shaFile(q))
      if (sha) await eliminaFile(q, sha, 'Elimina')
    }
    locale.delete(q)
    await del(chiaveLocale(q), negozioFile).catch(() => {})
    await del(chiaveLocale(q), negozioMedia).catch(() => {})
    if (q === p || q.startsWith('elaborazioni/')) togli(q)
  }
}

// --- allegati ---

const urlMedia = new Map<string, Promise<string>>()
/** Indirizzo (blob:) di un allegato decifrato. Serve il diario aperto. */
export function urlAllegato(p: string, mime: string): Promise<string> {
  let u = urlMedia.get(p)
  if (!u) {
    u = (async () => {
      const k = privata.value
      if (!k) throw new Error('Diario chiuso')
      let cifrati = await get<Bytes>(chiaveLocale(p), negozioMedia).catch(() => undefined)
      if (!cifrati) {
        const blob = await leggiFileGrezzo(p)
        if (!blob) throw new Error('Allegato non ancora arrivato su GitHub')
        cifrati = new Uint8Array(await blob.arrayBuffer())
        await set(chiaveLocale(p), cifrati, negozioMedia).catch(() => {})
      }
      return URL.createObjectURL(new Blob([await decifra(cifrati, k)], { type: mime }))
    })()
    u.catch(() => urlMedia.delete(p))
    urlMedia.set(p, u)
  }
  return u
}
watch(privata, (k) => {
  if (k) return
  for (const u of urlMedia.values()) void u.then(URL.revokeObjectURL, () => {})
  urlMedia.clear()
})

// --- libri (libri.json, non cifrato) ---

async function ricaricaLibri() {
  const f = await leggiJson<FileLibri>('libri.json')
  shaLibri = f?.sha
  stato.libri = f?.dati.libri ?? []
  await set(chiaveLocale('libri.json'), { sha: shaLibri ?? '', libri: stato.libri }, negozioVari).catch(() => {})
}

/** Cambia l'elenco dei libri; se nel frattempo è cambiato su GitHub, lo rilegge e riapplica la modifica. */
export async function cambiaLibri(cambia: (libri: Libro[]) => void): Promise<void> {
  for (let tentativo = 0; tentativo < 3; tentativo++) {
    const libri = JSON.parse(JSON.stringify(stato.libri)) as Libro[]
    cambia(libri)
    try {
      shaLibri = await scriviJson('libri.json', { libri } satisfies FileLibri, 'Libri', shaLibri || undefined)
      stato.libri = libri
      await set(chiaveLocale('libri.json'), { sha: shaLibri, libri }, negozioVari).catch(() => {})
      return
    } catch (e) {
      if (!(e instanceof ErroreGitHub && (e.conflitto || e.stato === 404))) throw e
      await ricaricaLibri()
    }
  }
  throw new Error('Non riesco a salvare i libri: riprova')
}

/** Per «Prova senza account» e per cambiare repo: dimentica la copia locale */
export async function dimenticaLocale(): Promise<void> {
  locale.clear()
  svuotaMemoria()
  stato.libri = []
  shaLibri = undefined
  etagAlbero = null
}

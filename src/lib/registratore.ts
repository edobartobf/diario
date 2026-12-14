// Registrazione dei vocali. Ogni 5 secondi il pezzo appena registrato si salva in IndexedDB: se Android chiude
// l'app a metà, al riavvio la registrazione si recupera. Mentre si registra lo schermo resta acceso.
import { clear, createStore, entries, set } from 'idb-keyval'

const negozio = createStore('diario-registrazione', 'pezzi')
const MASSIMO_MS = 30 * 60 * 1000
// ~240 KB al minuto: il parlato resta chiaro e Whisper lo capisce bene
const BIT_AL_SECONDO = 32_000

export interface Vocale {
  blob: Blob
  mime: string
  durata: number
}

/** dove va la nota: si salva con i pezzi, così una registrazione interrotta torna al suo posto */
export interface Destinazione {
  libro?: string
  conclusiva?: boolean
}

export interface Registrazione {
  inizio: number
  ferma(): Promise<Vocale>
  annulla(): Promise<void>
  /** si esce dalla schermata: si ferma ma i pezzi restano, e al ritorno si offre di salvarla */
  interrompi(): void
  /** volume della voce adesso, da 0 a 1 (per disegnare l'onda) */
  livello(): number
}

export const registrazioneDisponibile = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

function formato(): string {
  for (const m of ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']) if (MediaRecorder.isTypeSupported(m)) return m
  return ''
}

export async function registra(fineAutomatica: () => void, destinazione: Destinazione = {}): Promise<Registrazione> {
  let flusso: MediaStream
  try {
    flusso = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
  } catch {
    throw new Error('Microfono non disponibile: controlla il permesso del microfono per il Diario')
  }
  const mimeType = formato()
  const rec = new MediaRecorder(flusso, { mimeType: mimeType || undefined, audioBitsPerSecond: BIT_AL_SECONDO })
  const mime = rec.mimeType || mimeType || 'audio/webm'
  const pezzi: Blob[] = []
  const inizio = Date.now()
  // chi chiama ha già salvato l'eventuale registrazione interrotta (Scrivi.vue)
  await clear(negozio).catch(() => {})
  await set('info', { mime, inizio, ...destinazione }, negozio).catch(() => {})

  rec.ondataavailable = (e) => {
    if (!e.data.size) return
    pezzi.push(e.data)
    void set(`pezzo-${String(pezzi.length).padStart(5, '0')}`, e.data, negozio).catch(() => {})
  }

  let schermo: WakeLockSentinel | null = null
  const tieniAcceso = async () => {
    if (document.visibilityState === 'visible' && rec.state === 'recording') schermo = await navigator.wakeLock?.request('screen').catch(() => null)
  }
  document.addEventListener('visibilitychange', tieniAcceso)
  void tieniAcceso()
  const limite = setTimeout(fineAutomatica, MASSIMO_MS)

  const chiudi = () => {
    clearTimeout(limite)
    document.removeEventListener('visibilitychange', tieniAcceso)
    void schermo?.release().catch(() => {})
    flusso.getTracks().forEach((t) => t.stop())
  }

  // volume per l'onda: se l'AudioContext non parte, l'onda resta piatta e la registrazione va avanti lo stesso
  let analisi: AnalyserNode | null = null
  let contesto: AudioContext | null = null
  try {
    contesto = new AudioContext()
    analisi = contesto.createAnalyser()
    analisi.fftSize = 512
    contesto.createMediaStreamSource(flusso).connect(analisi)
  } catch {
    analisi = null
  }
  const campioni = new Uint8Array(512)
  const livello = () => {
    if (!analisi) return 0
    analisi.getByteTimeDomainData(campioni)
    let somma = 0
    for (const c of campioni) somma += ((c - 128) / 128) ** 2
    return Math.min(1, Math.sqrt(somma / campioni.length) * 4)
  }
  const chiudiConAudio = () => {
    chiudi()
    void contesto?.close().catch(() => {})
  }

  rec.start(5000)

  return {
    inizio,
    ferma: () =>
      new Promise<Vocale>((ok) => {
        rec.onstop = () => {
          chiudiConAudio()
          // la copia in IndexedDB resta finché la nota non è salvata (dimenticaRegistrazione)
          ok({ blob: new Blob(pezzi, { type: mime }), mime, durata: Math.round((Date.now() - inizio) / 1000) })
        }
        rec.stop()
      }),
    annulla: async () => {
      rec.ondataavailable = null
      rec.onstop = chiudiConAudio
      rec.stop()
      await dimenticaRegistrazione()
    },
    interrompi: () => {
      rec.onstop = chiudiConAudio
      rec.stop()
    },
    livello,
  }
}

/** Registrazione rimasta a metà (app chiusa mentre registrava) */
export async function registrazioneInterrotta(): Promise<(Vocale & Destinazione) | null> {
  try {
    const tutte = await entries<string, unknown>(negozio)
    const info = tutte.find(([k]) => k === 'info')?.[1] as ({ mime: string; inizio: number } & Destinazione) | undefined
    const pezzi = tutte.filter(([k]) => k.startsWith('pezzo-')).map(([, v]) => v as Blob)
    if (!info || !pezzi.length) return null
    // durata stimata: 5 secondi per pezzo
    return { blob: new Blob(pezzi, { type: info.mime }), mime: info.mime, durata: pezzi.length * 5, libro: info.libro, conclusiva: info.conclusiva }
  } catch {
    return null
  }
}

export const dimenticaRegistrazione = () => clear(negozio).catch(() => {})

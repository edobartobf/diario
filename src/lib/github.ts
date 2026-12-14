// Lettura e scrittura dei file del repo dati tramite le API di GitHub (Contents API).
import { rispostaDemo } from './demo'
import { impostazioni } from './impostazioni'

const API = 'https://api.github.com'

export class ErroreGitHub extends Error {
  stato: number
  constructor(stato: number, messaggio: string) {
    super(messaggio)
    this.stato = stato
  }
  /** Il file è cambiato nel frattempo (sha non più valido) */
  get conflitto() {
    return this.stato === 409 || this.stato === 422
  }
}

async function richiesta(percorso: string, init: RequestInit = {}): Promise<Response> {
  if (!impostazioni.token) throw new ErroreGitHub(401, 'Token non configurato')
  let risposta: Response
  try {
    risposta = impostazioni.token === 'demo' ? rispostaDemo(percorso, init) : await fetch(`${API}${percorso}`, {
      ...init,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${impostazioni.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.headers ?? {}),
      },
    })
  } catch {
    throw new ErroreGitHub(0, 'Nessuna connessione')
  }
  // 304 = "non è cambiato" (risposta a If-None-Match), 404 = file assente: li gestisce chi chiama
  if (!risposta.ok && risposta.status !== 304 && risposta.status !== 404) {
    let dettaglio = ''
    try {
      dettaglio = (await risposta.json()).message ?? ''
    } catch {
      /* corpo non JSON */
    }
    throw new ErroreGitHub(risposta.status, messaggioErrore(risposta.status, dettaglio))
  }
  return risposta
}

function messaggioErrore(stato: number, dettaglio: string): string {
  if (stato === 401) return 'Token non valido o scaduto'
  if (stato === 403) return `Accesso negato (${dettaglio || 'permessi del token'})`
  if (stato === 409 || stato === 422) return 'Il file è stato modificato nel frattempo'
  return `Errore GitHub ${stato}${dettaglio ? `: ${dettaglio}` : ''}`
}

const contenuti = (percorso: string) => `/repos/${impostazioni.repo}/contents/${percorso.split('/').map(encodeURIComponent).join('/')}`

// --- base64 compatibile con UTF-8 (accenti) e con file binari ---
export function bytesInBase64(bytes: Uint8Array): string {
  let binario = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binario)
}
export const testoInBase64 = (testo: string) => bytesInBase64(new TextEncoder().encode(testo))
export const base64InBytes = (b64: string) => Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0))
export const base64InTesto = (b64: string) => new TextDecoder().decode(base64InBytes(b64))

export interface FileJson<T> {
  dati: T
  sha: string
}

/** Legge un file JSON. Restituisce null se non esiste. */
export async function leggiJson<T>(percorso: string): Promise<FileJson<T> | null> {
  const r = await richiesta(contenuti(percorso))
  if (r.status === 404) return null
  const corpo = await r.json()
  return { dati: JSON.parse(base64InTesto(corpo.content)) as T, sha: corpo.sha }
}

/** Legge un file così com'è (es. una foto). Restituisce null se non esiste. */
export async function leggiFileGrezzo(percorso: string): Promise<Blob | null> {
  const r = await richiesta(contenuti(percorso), { headers: { Accept: 'application/vnd.github.raw' } })
  if (r.status === 404) return null
  return r.blob()
}

/** sha attuale di un file (serve per eliminarlo). null se non esiste. */
export async function shaFile(percorso: string): Promise<string | null> {
  const r = await richiesta(contenuti(percorso))
  if (r.status === 404) return null
  return ((await r.json()) as { sha: string }).sha
}

/** Crea o aggiorna un file. Con sha: aggiorna solo se il file non è cambiato (altrimenti errore con conflitto=true). */
export async function scriviFile(percorso: string, contenutoBase64: string, messaggio: string, sha?: string): Promise<string> {
  const r = await richiesta(contenuti(percorso), {
    method: 'PUT',
    body: JSON.stringify({ message: messaggio, content: contenutoBase64, ...(sha ? { sha } : {}) }),
  })
  if (r.status === 404) throw new ErroreGitHub(404, 'Repo dei dati non trovato: controlla il nome e i permessi del token')
  return (await r.json()).content.sha
}

export const scriviJson = (percorso: string, dati: unknown, messaggio: string, sha?: string) =>
  scriviFile(percorso, testoInBase64(JSON.stringify(dati, null, 2) + '\n'), messaggio, sha)

export async function eliminaFile(percorso: string, sha: string, messaggio: string): Promise<void> {
  await richiesta(contenuti(percorso), { method: 'DELETE', body: JSON.stringify({ message: messaggio, sha }) })
}

export interface VoceAlbero {
  path: string
  sha: string
  type: 'blob' | 'tree'
}

/**
 * Tutti i file del repo in una richiesta (la Contents API elenca al massimo 1000 file per cartella).
 * Con l'etag dell'ultima volta: se non è cambiato niente risponde 304, che non conta nel limite di richieste.
 */
export async function leggiAlbero(etag: string | null): Promise<{ cambiato: false } | { cambiato: true; voci: VoceAlbero[]; etag: string | null }> {
  const r = await richiesta(`/repos/${impostazioni.repo}/git/trees/HEAD?recursive=1`, etag ? { headers: { 'If-None-Match': etag } } : {})
  if (r.status === 304) return { cambiato: false }
  if (r.status === 404) return { cambiato: true, voci: [], etag: null }
  const corpo = (await r.json()) as { tree: VoceAlbero[]; truncated: boolean }
  // shortcut: oltre 100.000 file l'albero arriva troncato; servirebbe leggerlo cartella per cartella
  if (corpo.truncated) console.warn('Albero del repo troncato')
  return { cambiato: true, voci: corpo.tree.filter((v) => v.type === 'blob'), etag: r.headers.get('ETag') }
}

/** Contenuto di un file dal suo sha (blob git) */
export async function leggiBlob(sha: string): Promise<Uint8Array<ArrayBuffer>> {
  const r = await richiesta(`/repos/${impostazioni.repo}/git/blobs/${sha}`)
  if (r.status === 404) throw new ErroreGitHub(404, 'File sparito dal repo')
  return base64InBytes(((await r.json()) as { content: string }).content)
}

/** Controlla che il token veda il repo e possa scriverci. */
export async function verificaAccesso(): Promise<{ ok: boolean; messaggio: string }> {
  try {
    const r = await richiesta(`/repos/${impostazioni.repo}`)
    if (r.status === 404) return { ok: false, messaggio: 'Repo non trovato, oppure il token non ha accesso a questo repo' }
    const repo = await r.json()
    if (repo.permissions && !repo.permissions.push) return { ok: false, messaggio: 'Il token può leggere ma non scrivere' }
    return { ok: true, messaggio: `Collegato a ${repo.full_name}` }
  } catch (e) {
    return { ok: false, messaggio: e instanceof Error ? e.message : String(e) }
  }
}


// Cifratura del diario (WebCrypto). Ogni file ha una chiave AES-256-GCM nuova, cifrata con la chiave pubblica
// del diario (RSA-OAEP-SHA256). Per scrivere basta la pubblica, quindi si scrive senza password; per leggere serve
// la privata, che nel repo sta cifrata con la password (PBKDF2-SHA256 → AES-GCM) e in chiaro solo nei segreti della Action.
// Formato di un file: "DIA1" | u16 lunghezza della chiave cifrata | chiave cifrata | iv (12 byte) | dati cifrati + tag.
// Lo stesso formato è in elaboratore/cripto.py: se cambia qui, va cambiato anche lì (test/cripto.test.ts li prova insieme).

const MAGIA = new TextEncoder().encode('DIA1')
const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' }
export type Bytes = Uint8Array<ArrayBuffer>
const ITERAZIONI = 600_000

export interface FileChiavi {
  v: 1
  /** chiave pubblica, SPKI in base64 */
  pubblica: string
  /** chiave privata PKCS#8 cifrata con la password */
  privata: { kdf: 'PBKDF2-SHA256'; iterazioni: number; sale: string; iv: string; dati: string }
}

export function inBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
export const daBase64 = (b64: string) => Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0))

export const importaPubblica = (spki: string) => crypto.subtle.importKey('spki', daBase64(spki), RSA, false, ['encrypt'])

export async function cifra(dati: Bytes, pubblica: CryptoKey): Promise<Bytes> {
  const grezza = crypto.getRandomValues(new Uint8Array(32))
  const chiave = await crypto.subtle.importKey('raw', grezza, 'AES-GCM', false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const [avvolta, cifrati] = await Promise.all([
    crypto.subtle.encrypt(RSA, pubblica, grezza).then((b) => new Uint8Array(b)),
    crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chiave, dati).then((b) => new Uint8Array(b)),
  ])
  const out = new Uint8Array(4 + 2 + avvolta.length + 12 + cifrati.length)
  out.set(MAGIA, 0)
  new DataView(out.buffer).setUint16(4, avvolta.length)
  out.set(avvolta, 6)
  out.set(iv, 6 + avvolta.length)
  out.set(cifrati, 6 + avvolta.length + 12)
  return out
}

export async function decifra(busta: Bytes, privata: CryptoKey): Promise<Bytes> {
  if (busta.length < 18 || MAGIA.some((b, i) => busta[i] !== b)) throw new Error('File non cifrato dal diario')
  const n = new DataView(busta.buffer, busta.byteOffset).getUint16(4)
  const grezza = await crypto.subtle.decrypt(RSA, privata, busta.subarray(6, 6 + n))
  const chiave = await crypto.subtle.importKey('raw', grezza, 'AES-GCM', false, ['decrypt'])
  const iv = busta.subarray(6 + n, 6 + n + 12)
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, chiave, busta.subarray(6 + n + 12)))
}

export const cifraJson = (dati: unknown, pubblica: CryptoKey) => cifra(new TextEncoder().encode(JSON.stringify(dati)), pubblica)
export const decifraJson = async <T>(busta: Bytes, privata: CryptoKey): Promise<T> =>
  JSON.parse(new TextDecoder().decode(await decifra(busta, privata))) as T

async function chiaveDaPassword(password: string, sale: Bytes, iterazioni: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sale, iterations: iterazioni }, base, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ])
}

/** Apre la chiave privata con la password. La chiave restituita non è esportabile: si può solo usare per decifrare. */
export async function apriPrivata(chiavi: FileChiavi, password: string): Promise<CryptoKey> {
  const p = chiavi.privata
  const k = await chiaveDaPassword(password, daBase64(p.sale), p.iterazioni)
  let pkcs8: ArrayBuffer
  try {
    pkcs8 = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: daBase64(p.iv) }, k, daBase64(p.dati))
  } catch {
    throw new Error('Password sbagliata')
  }
  return crypto.subtle.importKey('pkcs8', pkcs8, RSA, false, ['decrypt'])
}

/** Crea una coppia di chiavi (per la modalità di prova e i test; quelle vere le crea elaboratore/crea_chiavi.py). */
export async function creaChiavi(password: string, iterazioni = ITERAZIONI): Promise<FileChiavi> {
  const coppia = await crypto.subtle.generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt'])
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', coppia.publicKey))
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', coppia.privateKey))
  const sale = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const k = await chiaveDaPassword(password, sale, iterazioni)
  const dati = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, pkcs8))
  return {
    v: 1,
    pubblica: inBase64(spki),
    privata: { kdf: 'PBKDF2-SHA256', iterazioni, sale: inBase64(sale), iv: inBase64(iv), dati: inBase64(dati) },
  }
}

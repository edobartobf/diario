// Diario aperto o chiuso. Aperto = la chiave privata è in memoria (e in IndexedDB, non esportabile, così resta
// aperto anche se Android chiude l'app). Si chiude dopo un'ora senza usarlo, o con «Blocca».
import { createStore, del, get, set } from 'idb-keyval'
import { computed, shallowRef } from 'vue'
import { apriPrivata, importaPubblica } from './cripto'
import { impostazioni } from './impostazioni'

const DURATA = 60 * 60 * 1000
const negozio = createStore('diario-sessione', 'sessione')

interface Sessione {
  chiave: CryptoKey
  scade: number
  repo: string
}

export const privata = shallowRef<CryptoKey | null>(null)
export const aperto = computed(() => !!privata.value)
let scade = 0

/** All'avvio: riprende la sessione se non è scaduta */
export async function riprendi(): Promise<void> {
  let s: Sessione | undefined
  try {
    s = await get<Sessione>('corrente', negozio)
  } catch {
    /* IndexedDB non disponibile: si riapre con la password */
  }
  if (s && s.scade > Date.now() && s.repo === impostazioni.repo) {
    scade = s.scade
    privata.value = s.chiave
  } else if (s) {
    await del('corrente', negozio).catch(() => {})
  }
}

export async function apri(password: string): Promise<void> {
  if (!impostazioni.chiavi) throw new Error('Diario non collegato')
  privata.value = await apriPrivata(impostazioni.chiavi, password)
  await rinnova(true)
}

export async function blocca(): Promise<void> {
  privata.value = null
  scade = 0
  await del('corrente', negozio).catch(() => {})
}

/** Ogni volta che si usa l'app l'ora riparte (al massimo una scrittura al minuto) */
async function rinnova(forza = false): Promise<void> {
  if (!privata.value) return
  const ora = Date.now()
  if (!forza && scade - ora > DURATA - 60_000) return
  scade = ora + DURATA
  await set('corrente', { chiave: privata.value, scade, repo: impostazioni.repo } satisfies Sessione, negozio).catch(() => {})
}

function controlla() {
  if (privata.value && Date.now() > scade) void blocca()
}

if (typeof window !== 'undefined') {
  for (const evento of ['pointerdown', 'keydown']) addEventListener(evento, () => void rinnova(), { passive: true })
  setInterval(controlla, 30_000)
  document.addEventListener('visibilitychange', controlla)
}

let pubblicaPronta: Promise<CryptoKey> | null = null
let pubblicaDi = ''
/** Chiave pubblica: basta per scrivere, anche a diario chiuso */
export function pubblica(): Promise<CryptoKey> {
  const spki = impostazioni.chiavi?.pubblica
  if (!spki) return Promise.reject(new Error('Diario non collegato'))
  if (!pubblicaPronta || pubblicaDi !== spki) {
    pubblicaDi = spki
    pubblicaPronta = importaPubblica(spki)
  }
  return pubblicaPronta
}

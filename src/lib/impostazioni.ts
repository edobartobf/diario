// Impostazioni del telefono: token GitHub, repo dei dati e chiavi del diario. Restano solo qui (localStorage).
import { computed, reactive, watch } from 'vue'
import type { FileChiavi } from './cripto'

export const REPO_PREDEFINITO = 'edobartobf/diario-data'
const CHIAVE = 'diario:impostazioni'

interface Impostazioni {
  token: string
  repo: string
  /** chiavi.json letto al collegamento e tenuto fisso: se qualcuno lo cambia nel repo, il telefono continua a usare queste */
  chiavi: FileChiavi | null
}

const VUOTE: Impostazioni = { token: '', repo: REPO_PREDEFINITO, chiavi: null }

function carica(): Impostazioni {
  try {
    return { ...VUOTE, ...JSON.parse(localStorage.getItem(CHIAVE) ?? '{}') }
  } catch {
    return { ...VUOTE }
  }
}

export const impostazioni = reactive<Impostazioni>(carica())

watch(impostazioni, (v) => {
  try {
    localStorage.setItem(CHIAVE, JSON.stringify(v))
  } catch {
    /* modalità privata: le impostazioni durano solo questa sessione */
  }
})

export const configurata = computed(() => !!impostazioni.token && !!impostazioni.repo && !!impostazioni.chiavi)
/** Prova senza GitHub: i dati restano su questo telefono, NON cifrati nel localStorage, e la password è "prova". */
export const inProva = computed(() => impostazioni.token === 'demo')

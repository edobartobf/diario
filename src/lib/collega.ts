import { aggiorna, caricaLocale, dimenticaLocale } from './archivio'
import type { FileChiavi } from './cripto'
import { leggiJson, verificaAccesso } from './github'
import { impostazioni } from './impostazioni'
import { blocca } from './sessione'

/** Collega il telefono al repo dei dati: controlla il token e legge chiavi.json, che da qui in poi resta fisso. */
export async function collega(token: string, repo: string): Promise<void> {
  await blocca()
  impostazioni.token = token.trim()
  impostazioni.repo = repo.trim()
  impostazioni.chiavi = null
  const accesso = await verificaAccesso()
  if (!accesso.ok) throw new Error(accesso.messaggio)
  const chiavi = await leggiJson<FileChiavi>('chiavi.json')
  if (!chiavi) throw new Error('Nel repo manca chiavi.json: va creato prima con elaboratore/crea_chiavi.py')
  impostazioni.chiavi = chiavi.dati
  await dimenticaLocale()
  await caricaLocale()
  await aggiorna()
}

export async function scollega(): Promise<void> {
  await blocca()
  impostazioni.token = ''
  impostazioni.chiavi = null
  await dimenticaLocale()
}

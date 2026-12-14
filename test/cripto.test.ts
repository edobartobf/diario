import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { apriPrivata, cifra, creaChiavi, decifra, importaPubblica } from '../src/lib/cripto'

const testo = 'Capitolo 54: bellissimo. Però oggi sono arrabbiato con tutti — àèìòù 🙂'

describe('cifratura', () => {
  it('cifra e decifra, e rifiuta la password sbagliata', async () => {
    const chiavi = await creaChiavi('segreta', 1000)
    const busta = await cifra(new TextEncoder().encode(testo), await importaPubblica(chiavi.pubblica))
    const privata = await apriPrivata(chiavi, 'segreta')
    expect(new TextDecoder().decode(await decifra(busta, privata))).toBe(testo)
    await expect(apriPrivata(chiavi, 'sbagliata')).rejects.toThrow('Password sbagliata')
  })

  it('app e Action si capiscono (JS → Python → JS)', async () => {
    const cartella = mkdtempSync(join(tmpdir(), 'diario-'))
    const chiavi = await creaChiavi('pw di prova', 1000)
    writeFileSync(join(cartella, 'chiavi.json'), JSON.stringify(chiavi))
    writeFileSync(join(cartella, 'password.txt'), 'pw di prova')
    writeFileSync(join(cartella, 'da_js.bin'), await cifra(new TextEncoder().encode(testo), await importaPubblica(chiavi.pubblica)))
    execFileSync('python3', [join(__dirname, '../elaboratore/cripto.py'), '--prova', cartella])
    const risposta = await decifra(new Uint8Array(readFileSync(join(cartella, 'da_py.bin'))), await apriPrivata(chiavi, 'pw di prova'))
    rmSync(cartella, { recursive: true })
    expect(new TextDecoder().decode(risposta)).toBe(`python ha letto: ${testo}`)
  })
})

import { describe, expect, it } from 'vitest'
import { leggiBloccoNote, titoloBase } from '../src/lib/kindle'

// Righe come le estrae pdf.js dal PDF «Blocco note» del Kindle (testo inventato)
const IT = [
  '1',
  'Un libro di prova (Collana Vol. 3)',
  'di Mario Rossi, Anna Bianchi',
  'Kindle Instant Book Preview gratuita: https://read.amazon.com/kp/kshare?asin=X',
  'Annotazioni (3)',
  '• 2 evidenziazioni | Verde (2)',
  'XII',
  'Pagina 12 | Evidenzia (Verde)',
  'Prima frase che va a capo',
  'e continua qui.',
  '15 dic 2026',
  'Pagina 40 | Nota',
  'Un mio commento',
  '2',
  'a cavallo di due pagine.',
  '3 gen 2027',
  'Posizione 812 | Evidenzia (Giallo)',
  'Ultima frase.',
]

describe('Kindle', () => {
  it('legge il blocco note in italiano', () => {
    const b = leggiBloccoNote(IT)!
    expect(b.titolo).toBe('Un libro di prova (Collana Vol. 3)')
    expect(b.autore).toBe('Mario Rossi, Anna Bianchi')
    expect(b.voci).toEqual([
      { tipo: 'evidenziazione', testo: 'Prima frase che va a capo e continua qui.', giorno: '2026-12-15' },
      { tipo: 'nota', testo: 'Un mio commento a cavallo di due pagine.', giorno: '2027-01-03' },
      { tipo: 'evidenziazione', testo: 'Ultima frase.', giorno: undefined },
    ])
  })

  it("legge anche l'inglese e rifiuta i PDF qualsiasi", () => {
    const b = leggiBloccoNote(['A Test Book', 'by Jane Doe', 'Page 5 | Highlight (Yellow)', 'Some sentence.', 'Dec 15, 2026'])!
    expect(b.autore).toBe('Jane Doe')
    expect(b.voci[0]).toEqual({ tipo: 'evidenziazione', testo: 'Some sentence.', giorno: '2026-12-15' })
    expect(leggiBloccoNote(['Fattura n. 3', 'Totale 12 euro'])).toBeNull()
  })

  it('confronta i titoli senza la collana', () => {
    expect(titoloBase('Il deserto dei Tartari (Oscar classici moderni Vol. 24)')).toBe('il deserto dei tartari')
  })
})

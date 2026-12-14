import { describe, expect, it } from 'vitest'
import { libroGoodreads, separaLink } from '../src/lib/condivisi'
import { tagDa } from '../src/lib/formato'

describe('testi', () => {
  it('riconosce un libro condiviso da Goodreads', () => {
    const { url, testo } = separaLink('', 'Check out Il nome della rosa by Umberto Eco on Goodreads https://www.goodreads.com/book/show/119073.Il_nome_della_rosa')
    expect(libroGoodreads(url, testo)).toEqual({ titolo: 'Il nome della rosa', autore: 'Umberto Eco', goodreads: '119073' })
    expect(libroGoodreads('https://example.com', 'altro')).toBeNull()
  })

  it('prende i #tag dal testo', () => {
    expect(tagDa('Oggi #Lavoro pesante, #scout e ancora #lavoro')).toEqual(['lavoro', 'scout'])
  })
})

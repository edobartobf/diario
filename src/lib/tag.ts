// Temi (#tag) di una nota: quelli scritti con # e quelli proposti da Haiku, finché non li rivedi a mano.
import { modifica, stato } from './archivio'
import type { Nota } from './tipi'

export function tagDi(n: Nota): string[] {
  if (n.tag_rivisti) return n.tag
  return [...new Set([...n.tag, ...(stato.elaborazioni[n.id]?.tag ?? [])])]
}

export const pulisciTag = (t: string) => t.trim().replace(/^#+/, '').toLowerCase().replace(/\s+/g, '-')

export async function cambiaTag(n: Nota, tag: string[]): Promise<void> {
  await modifica('note', n.id, { ...n, tag: [...new Set(tag.map(pulisciTag).filter(Boolean))], tag_rivisti: true })
}

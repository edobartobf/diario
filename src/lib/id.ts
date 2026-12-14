/** id corto, ordinabile per data: es. "mh8k2x-4f9a" */
export function nuovoId(): string {
  const tempo = Date.now().toString(36)
  const caso = Math.random().toString(36).slice(2, 6).padEnd(4, '0')
  return `${tempo}-${caso}`
}

/** Data locale AAAA-MM-GG (non UTC: una nota scritta alle 00:30 è di oggi, non di ieri) */
export function giornoDi(d = new Date()): string {
  const due = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`
}

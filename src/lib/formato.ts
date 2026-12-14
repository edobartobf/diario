const giornoLungoFmt = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })
const giornoAnnoFmt = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const oraFmt = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' })

const daGiorno = (g: string) => {
  const [a, m, d] = g.split('-').map(Number)
  return new Date(a, m - 1, d)
}

/** "lunedì 14 dicembre" (con l'anno se non è quest'anno) */
export function giornoLungo(g: string): string {
  const d = daGiorno(g)
  const s = (d.getFullYear() === new Date().getFullYear() ? giornoLungoFmt : giornoAnnoFmt).format(d)
  return s[0].toUpperCase() + s.slice(1)
}
export const ora = (iso: string) => oraFmt.format(new Date(iso))
export const durata = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
export const dataBreve = (g: string) => new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' }).format(daGiorno(g))

/** #parole nel testo → tag */
export const tagDa = (testo: string) => [...new Set([...testo.matchAll(/#([\p{L}\d_]+)/gu)].map((m) => m[1].toLowerCase()))]

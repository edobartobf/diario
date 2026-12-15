// Formato dei file del repo dati (cifrati, tranne libri.json e coda/). Descritto anche in DECISIONI.md.

export interface Media {
  /** media/<id>.bin */
  percorso: string
  tipo: 'audio' | 'foto'
  mime: string
  /** secondi, per i vocali */
  durata?: number
}

/** note/<id>.bin: un pensiero, un vocale, una foto. Il giorno è quello in cui è stata scritta. */
export interface Nota {
  id: string
  creata_il: string
  giorno: string
  testo: string
  media: Media[]
  /** id del libro, se la nota parla di un libro */
  libro?: string
  /** "Cosa mi resta": il parere finale sul libro (ne vale l'ultima) */
  conclusiva?: boolean
  /** frase sottolineata nel libro (dal Kindle), non un mio pensiero */
  citazione?: boolean
  tag: string[]
  /** i tag sono stati rivisti a mano: quelli proposti da Haiku non si aggiungono più */
  tag_rivisti?: boolean
  /** link condiviso da un'altra app */
  link?: string
  /** nota da cui è nata (accettando una proposta) */
  origine?: string
}

export type Lista = 'da_fare' | 'obiettivi' | 'regali'

/** elementi/<id>.bin: una voce delle liste */
export interface Elemento {
  id: string
  lista: Lista
  testo: string
  fatto: boolean
  fatto_il?: string
  /** AAAA-MM-GG */
  scadenza?: string
  /** regali: per chi; "me" = cosa vorrei io */
  per_chi?: string
  /** nota da cui è nato */
  origine?: string
  creato_il: string
}

export type TipoProposta = 'da_fare' | 'obiettivo' | 'regalo'

export interface Proposta {
  tipo: TipoProposta
  testo: string
  per_chi?: string | null
  scadenza?: string | null
  /** deciso sul telefono */
  stato?: 'accettata' | 'scartata'
}

/** elaborazioni/<id nota>.bin: scritto dalla Action (trascrizione e proposte di Haiku), poi il telefono segna le decisioni */
export interface Elaborazione {
  nota: string
  elaborata_il: string
  trascrizione?: string
  testo_pulito?: string
  tag: string[]
  proposte: Proposta[]
  errore?: string
}

/** libri.json (non cifrato: sono gli stessi dati di Goodreads). Solo i libri in lettura e quelli letti da quando c'è il diario. */
export interface Libro {
  id: string
  titolo: string
  autore: string
  scaffale: 'sto-leggendo' | 'letto'
  /** AAAA-MM-GG */
  letto_il?: string
  /** id del libro su Goodreads (se è arrivato da «Condividi»): evita doppioni */
  goodreads?: string
  copertina?: string
  aggiunto_il: string
}
export interface FileLibri {
  libri: Libro[]
}

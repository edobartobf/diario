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
  /** dove nel libro: "cap. 54", "p. 212" */
  punto?: string
  tag: string[]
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
  /** da fare: obiettivo di cui è un passo */
  obiettivo?: string
  /** nota da cui è nato */
  origine?: string
  creato_il: string
}

export type TipoProposta = 'da_fare' | 'obiettivo' | 'regalo' | 'nota_libro'

export interface Proposta {
  tipo: TipoProposta
  testo: string
  per_chi?: string | null
  libro?: string | null
  punto?: string | null
  scadenza?: string | null
  obiettivo?: string | null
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

/** libri.json (non cifrato: sono gli stessi dati pubblici di Goodreads) */
export interface Libro {
  id: string
  titolo: string
  autore: string
  scaffale: 'sto-leggendo' | 'da-leggere' | 'letto'
  letto_il?: string
  voto?: number
  goodreads?: string
  copertina?: string
  aggiunto_il: string
}
export interface FileLibri {
  libri: Libro[]
}

# Diario: decisioni di progetto

Decisioni prese il 14/12/2026 con Edoardo. Stessa impostazione di Dispensa e Scontrini: tutto su GitHub, nessun server.

## Cosa fa
- **Oggi**: si apre sul registratore. Un tocco, si parla, «Fine e salva»: la nota va sul giorno. Si può anche scrivere
  (`#parole` diventano tag), allegare foto, collegare un libro e il punto ("cap. 54").
- **Elaborazione**: la Action trascrive i vocali (Whisper `large-v3-turbo`) e Claude Haiku 5.5 restituisce il testo
  ripulito (stesse parole, senza intercalari), fino a 3 tag e le **proposte**: da fare, obiettivi, regali/desideri
  (`per_chi`, "me" = per sé), note sui libri. Il vocale e la trascrizione restano sempre interi nel diario.
- **Le proposte non si smistano da sole**: compaiono in «Da sistemare» su Oggi; Tieni/Scarta/Tieni tutte, con tipo,
  testo e persona modificabili. Ogni voce ricorda la nota da cui è nata.
- **Liste**: Da fare (con data), Obiettivi (con i loro passi concreti, che sono da fare collegati), Regali e desideri
  (per persona). Poche e fisse; il resto lo fanno i tag e la ricerca.
- **Diario**: cronologia per giorno e ricerca (testo, trascrizioni, tag, libri; senza accenti né maiuscole).
- **Libri**: libri.json. Goodreads resta dove Edoardo segna le letture, ma non si legge in automatico: il feed RSS e
  le pagine rispondono con una verifica anti-bot (provato il 14/12/2026 dalla VM). Lo storico arriva dall'export CSV,
  i nuovi si aggiungono cercandoli (Open Library) o con «Condividi → Diario» dall'app Goodreads.
- **Condividi** (Android): testo, link, foto e vocali (anche di WhatsApp) diventano una nota.

## Cifratura
- Ogni file ha una chiave AES-256-GCM nuova, cifrata con la chiave pubblica RSA-3072 (OAEP-SHA256) del diario.
  Formato in `src/lib/cripto.ts` ed `elaboratore/cripto.py` (`test/cripto.test.ts` li prova uno contro l'altro).
- **Scrivere non chiede la password** (basta la pubblica). **Rileggere sì**: la privata sta in `chiavi.json` cifrata
  con la password (PBKDF2-SHA256, 600.000 iterazioni). Aperto, il diario resta aperto finché lo si usa e si chiude dopo
  un'ora di pausa (chiave non esportabile in IndexedDB) o con «Blocca». La password sta in Bitwarden: il form di
  sblocco è un vero form di login (`username` + `current-password`) così si compila da lì.
- Il telefono fissa `chiavi.json` al momento del collegamento: se qualcuno lo cambia nel repo, il telefono continua a
  cifrare con la chiave vecchia.
- **Cosa protegge**: chi ottiene il token del telefono (telefono perso senza diario aperto, token finito in giro) o
  una copia del repo dati: vede solo file cifrati. **Non** protegge da:
  - chi prende il controllo dell'account GitHub `edobartobf`: può cambiare il codice pubblico che la Action esegue con
    la chiave privata (o GitHub stesso, che custodisce il segreto);
  - chi ha il telefono sbloccato con il diario aperto;
  - il codice delle altre app pubblicate su `edobartobf.github.io` (Dispensa, Scontrini, Watchlist): stessa origine,
    quindi potrebbero leggere token e chiave aperta del Diario. Sono app nostre; se un giorno servisse separarle,
    basta un dominio o un account GitHub dedicato.
  - La Action e Anthropic vedono il testo in chiaro mentre lo elaborano.
- La Action ha la chiave privata nel segreto `DIARIO_CHIAVE_PRIVATA`. Il token del telefono ha solo *Contents*: non
  può modificare i workflow (servirebbe il permesso *Workflows*), quindi non può farsi stampare il segreto.
- I messaggi dei commit, i nomi dei file e i log della Action non contengono mai contenuti.
- Persa la password, il diario non si legge più. Per leggerlo senza app: `elaboratore/decifra_tutto.py`.

## Architettura
```
 Telefono (PWA "Diario")                       GitHub, account edobartobf
┌─────────────────────────────┐   API REST   ┌───────────────────────────────────────┐
│ scrive con la chiave pubblica│ ───────────▶ │ diario-data (PRIVATO)                 │
│ coda d'invio (IndexedDB)     │              │   chiavi.json   libri.json            │
│ copia cifrata + chiaro in RAM│ ◀─────────── │   note/ elementi/ elaborazioni/ media/│
└─────────────────────────────┘              │   coda/<id>.json → Action elabora.yml │
          ▲ GitHub Pages                      └───────────────────────────────────────┘
┌─────────────────────────────┐                     │ Whisper (sul runner) + Haiku 5.5
│ diario (PUBBLICO): codice   │◀── la Action scarica elaboratore/ da qui
└─────────────────────────────┘
```
- **Coda d'invio**: una nota nuova (con i suoi allegati) va prima in IndexedDB, già cifrata, poi su GitHub in ordine:
  allegati, nota, `coda/<id>.json`. Senza rete resta lì e parte al ritorno. La registrazione salva un pezzo ogni 5
  secondi: se Android chiude l'app a metà, al riavvio si recupera.
- **Lettura**: un'unica richiesta all'albero del repo (Trees API, con etag: se non è cambiato niente costa zero), poi si
  scaricano solo i file cambiati. Gli allegati si scaricano quando si aprono.
- **Elaborazione**: la Action scrive file nuovi (`elaborazioni/<id>.bin`), non tocca la nota del telefono: niente
  conflitti. La trascrizione si salva prima di chiamare Haiku: se Haiku rifiuta (sfoghi) o fallisce, si perdono solo
  le proposte. Le decisioni (tieni/scarta) si segnano nell'elaborazione.

## Formato dei dati (tutti cifrati, tranne libri.json, chiavi.json e coda/)
Tipi in `src/lib/tipi.ts`.
- `note/<id>.bin`: `{id, creata_il, giorno, testo, media: [{percorso, tipo: audio|foto, mime, durata}], libro, punto, tag, link, origine}`
- `elementi/<id>.bin`: `{id, lista: da_fare|obiettivi|regali, testo, fatto, fatto_il, scadenza, per_chi, obiettivo, origine, creato_il}`
- `elaborazioni/<id nota>.bin`: `{nota, elaborata_il, trascrizione, testo_pulito, tag, proposte: [{tipo, testo, per_chi, libro, punto, scadenza, obiettivo, stato}], errore}`
- `media/<id>.bin`: l'allegato cifrato (vocale webm/opus a 32 kbit/s, ~240 KB al minuto; foto JPEG ridotte a 2000 px).
- `libri.json`: `{libri: [{id, titolo, autore, scaffale: sto-leggendo|da-leggere|letto, letto_il, voto, goodreads, copertina, aggiunto_il}]}`

## Costi e limiti
- Actions su repo privato, piano Free: ~2.000 minuti al mese, contati per minuto iniziato. Una nota scritta non installa
  Whisper (la Action prima guarda se in coda ci sono vocali). I tempi veri vanno misurati sui primi giri. Finita la quota,
  le note restano «in elaborazione» finché il mese non riparte (o si rilancia la Action a mano).
- Apertura del diario: si decifra ogni file (RSA-3072), ~0,5 ms a file su edo-dev, sul telefono di più. Con qualche
  migliaio di file (un anno?) l'apertura arriva a diversi secondi: allora conviene una copia locale cifrata con una
  chiave di sessione, senza cambiare il formato del repo.
- Haiku 5.5: 0,10 $/M token in ingresso, 0,50 $/M in uscita: meno di un millesimo di euro a nota.
- Repo dati: i vocali pesano ~240 KB al minuto; GitHub consiglia di restare sotto qualche GB.

## Non ancora fatto
- Import dello storico da Goodreads (CSV), «chiedi al diario», promemoria (servirebbe un'app nativa), modifiche offline
  di note già inviate, liste personalizzate.

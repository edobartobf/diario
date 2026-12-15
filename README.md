# Diario

Note sui libri che sto leggendo (e un diario), come app installabile (PWA): pensieri scritti, vocali, foto delle pagine, frasi sottolineate sul Kindle,
e per ogni libro finito «Cosa mi resta». Il libro nuovo arriva con «Condividi → Diario» dall'app Goodreads. Una GitHub Action trascrive i vocali con
Whisper e Claude Haiku ripulisce il testo e propone voci per le liste. Tutto è cifrato: su GitHub ci sono solo file illeggibili.

App: https://edobartobf.github.io/diario/ · dati: repo privato `edobartobf/diario-data`.
Architettura, formato dei dati e scelte: [DECISIONI.md](DECISIONI.md).

- `npm run dev` · `npm test` · `npm run build`. Ogni push su `main` pubblica su GitHub Pages.
- In Altro → «Prova senza account» l'app gira senza GitHub (dati nel browser, in chiaro, password «prova», trascrizione finta).
- `elaboratore/`: il codice della Action (Python): `elabora.py` trascrive i vocali e chiede a Haiku testo e proposte. Test: `cd elaboratore && uv run --python 3.13 --with-requirements requirements.txt --with pytest pytest`
  (Whisper è in `requirements-whisper.txt`, che la Action installa solo se in coda c'è un vocale).

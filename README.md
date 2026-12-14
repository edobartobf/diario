# Diario

Diario personale e "secondo cervello", come app installabile (PWA): vocali a ruota libera, note scritte, foto, libri.
Una GitHub Action trascrive i vocali con Whisper e Claude Haiku propone cosa tirarne fuori (da fare, obiettivi, regali,
note sui libri); si conferma con un tocco. Tutto è cifrato: su GitHub ci sono solo file illeggibili.

App: https://edobartobf.github.io/diario/ · dati: repo privato `edobartobf/diario-data`.
Architettura, formato dei dati e scelte: [DECISIONI.md](DECISIONI.md).

- `npm run dev` · `npm test` · `npm run build`. Ogni push su `main` pubblica su GitHub Pages.
- In Altro → «Prova senza account» l'app gira senza GitHub (dati nel browser, in chiaro, password «prova», trascrizione finta).
- `elaboratore/`: il codice della Action (Python). Test: `cd elaboratore && uv run --python 3.13 --with-requirements requirements.txt --with pytest pytest`
  (Whisper è in `requirements-whisper.txt`, che la Action installa solo se in coda c'è un vocale).

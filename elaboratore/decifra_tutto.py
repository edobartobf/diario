"""Decifra tutto il diario in una cartella, per leggerlo senza l'app. Nel terminale:

    git clone git@github.com:edobartobf/diario-data.git
    uv run --with cryptography elaboratore/decifra_tutto.py diario-data diario-in-chiaro

Chiede la password. Scrive note, elementi ed elaborazioni come .json e gli allegati con la loro estensione.
Attenzione: la cartella di arrivo contiene il diario in chiaro.
"""

import getpass
import json
import sys
from pathlib import Path

from cripto import apri_privata, decifra

ESTENSIONI = {"audio/webm": ".webm", "audio/ogg": ".ogg", "audio/mp4": ".m4a", "image/jpeg": ".jpg", "image/png": ".png"}


def main(origine: Path, arrivo: Path) -> None:
    chiavi = json.loads((origine / "chiavi.json").read_text())
    try:
        privata = apri_privata(chiavi, getpass.getpass("Password del diario: "))
    except Exception:
        sys.exit("Password sbagliata.")
    mime = {}
    for cartella in ("note", "elementi", "elaborazioni"):
        (arrivo / cartella).mkdir(parents=True, exist_ok=True)
        for f in (origine / cartella).glob("*.bin"):
            dati = json.loads(decifra(f.read_bytes(), privata))
            (arrivo / cartella / f"{f.stem}.json").write_text(json.dumps(dati, ensure_ascii=False, indent=2))
            for m in dati.get("media", []):
                mime[m["percorso"]] = m["mime"].split(";")[0]
    (arrivo / "media").mkdir(exist_ok=True)
    for f in (origine / "media").glob("*.bin"):
        est = ESTENSIONI.get(mime.get(f"media/{f.name}", ""), ".bin")
        (arrivo / "media" / f"{f.stem}{est}").write_bytes(decifra(f.read_bytes(), privata))
    print(f"Fatto: il diario in chiaro è in {arrivo}")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))

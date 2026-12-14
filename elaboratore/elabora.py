"""Elabora le note in coda (coda/<id>.json, scritti dall'app dopo la nota): trascrive i vocali con Whisper, chiede a
Haiku testo ripulito, tag e proposte, e scrive elaborazioni/<id>.bin (cifrato con la chiave del diario).

Gira nella Action del repo dati, dalla cartella del repo:  python .app/elaboratore/elabora.py .
Variabili: DIARIO_CHIAVE_PRIVATA (PEM), ANTHROPIC_API_KEY.
I log sono visibili a chi vede il repo: qui si stampano solo id e tempi, mai contenuti.
"""

from __future__ import annotations

import datetime as dt
import io
import json
import os
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from cripto import carica_privata, cifra_json, decifra, decifra_json  # noqa: E402
import haiku  # noqa: E402

MODELLO_WHISPER = "large-v3-turbo"
_whisper = None


def trascrivi(audio: bytes) -> str:
    global _whisper
    if _whisper is None:
        from faster_whisper import WhisperModel

        _whisper = WhisperModel(MODELLO_WHISPER, device="cpu", compute_type="int8")
    segmenti, _ = _whisper.transcribe(io.BytesIO(audio), language="it", vad_filter=True)
    return " ".join(s.text.strip() for s in segmenti).strip()


def git(*args: str, cartella: Path) -> None:
    subprocess.run(["git", *args], cwd=cartella, check=True)


def salva_commit(cartella: Path, messaggio: str) -> None:
    git("add", "-A", "elaborazioni", "coda", cartella=cartella)
    if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=cartella).returncode == 0:
        return
    git("commit", "-q", "-m", messaggio, cartella=cartella)
    if not subprocess.run(["git", "remote"], cwd=cartella, capture_output=True, text=True).stdout.strip():
        return  # nei test non c'è un remoto
    # il telefono può aver scritto nel frattempo: ci si riallinea e si riprova
    for tentativo in range(1, 6):
        if subprocess.run(["git", "pull", "--rebase", "-q"], cwd=cartella).returncode == 0 and subprocess.run(["git", "push", "-q"], cwd=cartella).returncode == 0:
            return
        time.sleep(tentativo * 3)
    raise RuntimeError("push non riuscito")


def contesto(cartella: Path, privata, nota: dict) -> haiku.Contesto:
    libri = json.loads((cartella / "libri.json").read_text())["libri"] if (cartella / "libri.json").exists() else []
    elementi = []
    for f in sorted((cartella / "elementi").glob("*.bin")):
        try:
            elementi.append(decifra_json(f.read_bytes(), privata))
        except Exception:
            print(f"elemento illeggibile: {f.name}")
    tag: set[str] = set()
    for f in (cartella / "elaborazioni").glob("*.bin"):
        try:
            tag.update(decifra_json(f.read_bytes(), privata).get("tag", []))
        except Exception:
            pass
    aperti = [e for e in elementi if not e.get("fatto")]
    return haiku.Contesto(
        giorno=nota["giorno"],
        libri=libri,
        obiettivi=[{"id": e["id"], "testo": e["testo"]} for e in aperti if e["lista"] == "obiettivi"],
        da_fare=[e["testo"] for e in aperti if e["lista"] == "da_fare"],
        persone=sorted({e["per_chi"] for e in elementi if e.get("per_chi") and e["per_chi"] != "me"}),
        tag=sorted(tag),
        libro_nota=next((l for l in libri if l["id"] == nota.get("libro")), None),
    )


def eta_ore(id_nota: str) -> float:
    """L'id comincia con il momento di creazione in base 36 (millisecondi)."""
    try:
        return (time.time() * 1000 - int(id_nota.split("-")[0], 36)) / 3_600_000
    except ValueError:
        return 0


def elabora_nota(cartella: Path, id_nota: str, privata) -> None:
    pubblica = privata.public_key()
    marcatore = cartella / "coda" / f"{id_nota}.json"
    file_nota = cartella / "note" / f"{id_nota}.bin"
    file_el = cartella / "elaborazioni" / f"{id_nota}.bin"
    file_el.parent.mkdir(exist_ok=True)

    if not file_nota.exists():
        # nota eliminata, oppure il telefono non ha ancora finito di inviarla
        if eta_ore(id_nota) > 24:
            marcatore.unlink()
            salva_commit(cartella, "Elaborazione: nota assente")
        print(f"{id_nota}: nota assente")
        return
    nota = decifra_json(file_nota.read_bytes(), privata)
    # già elaborata in parte (esecuzione interrotta) o di nuovo in coda: si riparte da quello che c'è
    el: dict = decifra_json(file_el.read_bytes(), privata) if file_el.exists() else {"nota": id_nota, "tag": [], "proposte": []}
    if any(p.get("stato") for p in el["proposte"]):
        marcatore.unlink()
        salva_commit(cartella, "Elaborazione già fatta")
        return
    el["elaborata_il"] = dt.datetime.now(dt.UTC).isoformat(timespec="seconds")
    el.pop("errore", None)

    vocali = [m for m in nota.get("media", []) if m["tipo"] == "audio"]
    if vocali and not el.get("trascrizione"):
        inizio = time.monotonic()
        try:
            el["trascrizione"] = "\n\n".join(trascrivi(decifra((cartella / m["percorso"]).read_bytes(), privata)) for m in vocali)
        except Exception as e:
            print(f"{id_nota}: trascrizione fallita ({type(e).__name__})")
            el["errore"] = "La trascrizione non è riuscita: il vocale resta ascoltabile."
        print(f"{id_nota}: {sum(m.get('durata') or 0 for m in vocali)} s di vocale trascritti in {time.monotonic() - inizio:.0f} s")
        # la trascrizione si salva subito: se Haiku fallisce o si blocca, non si perde
        file_el.write_bytes(cifra_json(el, pubblica))
        salva_commit(cartella, "Trascrizione")

    testo = "\n\n".join(t for t in (nota.get("testo", "").strip(), el.get("trascrizione", "")) if t)
    if testo:
        try:
            a = haiku.analizza(testo, contesto(cartella, privata, nota))
            if vocali:
                el["testo_pulito"] = a.testo_pulito
            el["tag"] = a.tag
            el["proposte"] = [p.model_dump() for p in a.proposte]
            print(f"{id_nota}: {len(a.proposte)} proposte")
        except haiku.ErroreAnalisi as e:
            print(f"{id_nota}: analisi non riuscita")
            el.setdefault("errore", str(e))
    file_el.write_bytes(cifra_json(el, pubblica))
    marcatore.unlink()
    salva_commit(cartella, "Elaborazione")


def serve_whisper(cartella: Path) -> bool:
    """Se in coda c'è almeno un vocale: solo allora la Action installa Whisper e scarica il modello (minuti risparmiati)."""
    privata = carica_privata(os.environ["DIARIO_CHIAVE_PRIVATA"])
    for m in (cartella / "coda").glob("*.json"):
        f = cartella / "note" / f"{m.stem}.bin"
        if f.exists() and any(x["tipo"] == "audio" for x in decifra_json(f.read_bytes(), privata).get("media", [])):
            return True
    return False


def main(cartella: Path) -> int:
    privata = carica_privata(os.environ["DIARIO_CHIAVE_PRIVATA"])
    marcatori = sorted((cartella / "coda").glob("*.json"))
    if not marcatori:
        print("Niente da elaborare")
    falliti = 0
    for m in marcatori:
        try:
            elabora_nota(cartella, m.stem, privata)
        except Exception as e:
            falliti += 1
            print(f"{m.stem}: errore {type(e).__name__}")
    return 1 if falliti else 0


if __name__ == "__main__":
    if sys.argv[1:2] == ["--serve-whisper"]:
        print("si" if serve_whisper(Path(sys.argv[2])) else "no")
        sys.exit(0)
    sys.exit(main(Path(sys.argv[1] if len(sys.argv) > 1 else ".")))

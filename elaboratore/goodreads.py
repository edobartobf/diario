"""Aggiorna libri.json dal feed RSS di Goodreads: i libri «currently-reading» diventano «sto leggendo», e quelli
che passano su «read» diventano letti (l'app poi chiede «Cosa ti resta?»). I libri letti che il diario non conosce
non si aggiungono: lo storico sta su Goodreads.

Gira nella Action goodreads.yml del repo dati:  python goodreads.py libri.json
Variabile GOODREADS_RSS: il link RSS di My Books (con ?key=…), copiato dal sito di Goodreads. Solo libreria standard.
"""

from __future__ import annotations

import datetime as dt
import email.utils
import json
import os
import random
import re
import string
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

AGENTE = "Mozilla/5.0 (X11; Linux x86_64) diario-personale"


def url_scaffale(url: str, scaffale: str) -> str:
    parti = urllib.parse.urlsplit(url)
    q = dict(urllib.parse.parse_qsl(parti.query))
    q["shelf"] = scaffale
    q.setdefault("per_page", "100")
    return urllib.parse.urlunsplit(parti._replace(query=urllib.parse.urlencode(q)))


def scarica(url: str) -> bytes:
    richiesta = urllib.request.Request(url, headers={"User-Agent": AGENTE, "Accept": "application/rss+xml, application/xml"})
    with urllib.request.urlopen(richiesta, timeout=30) as r:
        return r.read()


def copertina(url: str) -> str | None:
    """Goodreads dà miniature (…._SY75_.jpg): togliendo il suffisso si ha l'immagine intera."""
    if not url or "nophoto" in url:
        return None
    return re.sub(r"\._S[XY]\d+_(?=\.\w+$)", "", url)


class FeedNonValido(Exception):
    pass


def voci(xml: bytes) -> list[dict]:
    try:
        radice = ET.fromstring(xml)
    except ET.ParseError as e:
        # Goodreads a volte risponde con una pagina di verifica anti-bot (202, corpo vuoto o HTML)
        raise FeedNonValido("risposta che non è un feed") from e
    risultato = []
    for item in radice.iter("item"):
        testo = lambda tag: (item.findtext(tag) or "").strip()
        letto = testo("user_read_at")
        try:
            letto = email.utils.parsedate_to_datetime(letto).date().isoformat() if letto else ""
        except (TypeError, ValueError):
            letto = ""
        risultato.append(
            {
                "goodreads": testo("book_id"),
                "titolo": testo("title"),
                "autore": testo("author_name"),
                "copertina": copertina(testo("book_large_image_url") or testo("book_image_url")),
                "letto_il": letto,
            }
        )
    return [v for v in risultato if v["goodreads"] and v["titolo"]]


def nuovo_id() -> str:
    """Come nuovoId() dell'app: millisecondi in base 36 e 4 caratteri a caso."""
    n, cifre = int(time.time() * 1000), string.digits + string.ascii_lowercase
    b36 = ""
    while n:
        n, r = divmod(n, 36)
        b36 = cifre[r] + b36
    return f"{b36}-{''.join(random.choices(cifre, k=4))}"


def titolo_base(t: str) -> str:
    """«Howling Dark (The Sun Eater, #2)» e «Howling Dark» sono lo stesso libro: senza serie, minuscolo."""
    return re.sub(r"\s*\([^()]*\)\s*$", "", t).strip().lower()


def trova(libri: list[dict], v: dict) -> dict | None:
    return next(
        (l for l in libri if l.get("goodreads") == v["goodreads"] or titolo_base(l["titolo"]) == titolo_base(v["titolo"])),
        None,
    )


def aggiorna(libri: list[dict], leggendo: list[dict], letti: list[dict], oggi: str) -> list[str]:
    """Modifica libri sul posto e restituisce cosa è cambiato (per il messaggio del commit)."""
    cambi = []
    for v in leggendo:
        l = trova(libri, v)
        if l is None:
            libri.append({"id": nuovo_id(), "titolo": v["titolo"], "autore": v["autore"], "scaffale": "sto-leggendo",
                          "goodreads": v["goodreads"], **({"copertina": v["copertina"]} if v["copertina"] else {}),
                          "aggiunto_il": dt.datetime.now(dt.UTC).isoformat(timespec="seconds")})
            cambi.append(f"inizia: {v['titolo']}")
            continue
        l.setdefault("goodreads", v["goodreads"])
        if not l.get("copertina") and v["copertina"]:
            l["copertina"] = v["copertina"]
        if l["scaffale"] != "sto-leggendo":
            l["scaffale"] = "sto-leggendo"
            l.pop("letto_il", None)
            cambi.append(f"rilegge: {v['titolo']}")
    for v in letti:
        l = trova(libri, v)
        if l is not None and l["scaffale"] == "sto-leggendo":
            l["scaffale"] = "letto"
            l["letto_il"] = v["letto_il"] or oggi
            l.setdefault("goodreads", v["goodreads"])
            cambi.append(f"finito: {v['titolo']}")
    return cambi


def main(percorso: Path) -> None:
    feed = os.environ.get("GOODREADS_RSS", "").strip()
    if not feed:
        print("GOODREADS_RSS non impostato: niente da fare")
        return
    try:
        leggendo = voci(scarica(url_scaffale(feed, "currently-reading")))
        letti = voci(scarica(url_scaffale(feed, "read")))
    except (OSError, FeedNonValido) as e:
        # niente da cambiare: si riprova al prossimo giro (gli errori HTTP sono OSError)
        print(f"Feed di Goodreads non leggibile ora: {type(e).__name__}: {e}")
        return
    dati = json.loads(percorso.read_text()) if percorso.exists() else {"libri": []}
    cambi = aggiorna(dati["libri"], leggendo, letti, dt.date.today().isoformat())
    print(f"In lettura su Goodreads: {len(leggendo)}. Cambi: {len(cambi)}")
    if cambi:
        percorso.write_text(json.dumps(dati, ensure_ascii=False, indent=2) + "\n")
        Path(os.environ.get("RISULTATO", "/dev/null")).write_text("Libri da Goodreads\n\n" + "\n".join(cambi) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "libri.json"))

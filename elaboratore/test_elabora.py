"""Prova l'elaborazione su un repo finto, senza Whisper né Anthropic:  uv run --with-requirements requirements.txt --with pytest pytest"""

import json
import subprocess
from pathlib import Path

import elabora
import haiku
from cripto import cifra, cifra_json, crea_chiavi, decifra_json, apri_privata


def prepara(tmp: Path):
    chiavi, pem = crea_chiavi("pw", iterazioni=1000)
    privata = apri_privata(chiavi, "pw")
    pub = privata.public_key()
    subprocess.run(["git", "init", "-q", str(tmp)], check=True)
    subprocess.run(["git", "-C", str(tmp), "config", "user.email", "t@t"], check=True)
    subprocess.run(["git", "-C", str(tmp), "config", "user.name", "t"], check=True)
    for c in ("note", "media", "coda", "elementi"):
        (tmp / c).mkdir()
    (tmp / "libri.json").write_text(json.dumps({"libri": [{"id": "l1", "titolo": "Il nome della rosa", "autore": "Eco", "scaffale": "sto-leggendo"}]}))
    (tmp / "elementi" / "o1.bin").write_bytes(cifra_json({"id": "o1", "lista": "obiettivi", "testo": "Imparare la LIS", "fatto": False, "creato_il": "x"}, pub))
    id_nota = "mh8k2x-4f9a"
    (tmp / "media" / "a1.bin").write_bytes(cifra(b"audio finto", pub))
    nota = {"id": id_nota, "creata_il": "2026-12-14T08:40:00Z", "giorno": "2026-12-14", "testo": "", "media": [{"percorso": "media/a1.bin", "tipo": "audio", "mime": "audio/webm", "durata": 42}], "tag": []}
    (tmp / "note" / f"{id_nota}.bin").write_bytes(cifra_json(nota, pub))
    (tmp / "coda" / f"{id_nota}.json").write_text("{}")
    subprocess.run(["git", "-C", str(tmp), "add", "-A"], check=True)
    subprocess.run(["git", "-C", str(tmp), "commit", "-qm", "init"], check=True)
    return privata, pem, id_nota


def test_trascrive_propone_e_toglie_dalla_coda(tmp_path, monkeypatch):
    privata, pem, id_nota = prepara(tmp_path)
    monkeypatch.setenv("DIARIO_CHIAVE_PRIVATA", pem)
    monkeypatch.setattr(elabora, "trascrivi", lambda audio: "ehm devo chiamare il dentista entro venerdì per la LIS")
    visto = {}

    def analizza(testo, contesto):
        visto["contesto"] = contesto
        a = haiku.Analisi(
            testo_pulito="Devo chiamare il dentista entro venerdì.",
            tag=["#Salute", "salute"],
            proposte=[
                haiku.PropostaH(tipo="da_fare", testo="Chiamare il dentista", per_chi="x", libro=None, punto=None, scadenza="2026-12-18", obiettivo="o1"),
                haiku.PropostaH(tipo="nota_libro", testo="Bello", per_chi=None, libro="inventato", punto="cap. 3", scadenza="domani", obiettivo=None),
            ],
        )
        haiku.correggi(a, contesto)
        return a

    monkeypatch.setattr(haiku, "analizza", analizza)
    assert elabora.main(tmp_path) == 0
    el = decifra_json((tmp_path / "elaborazioni" / f"{id_nota}.bin").read_bytes(), privata)
    assert el["trascrizione"].startswith("ehm devo")
    assert el["testo_pulito"] == "Devo chiamare il dentista entro venerdì."
    assert el["tag"] == ["salute"]
    p1, p2 = el["proposte"]
    assert (p1["obiettivo"], p1["scadenza"], p1["per_chi"]) == ("o1", "2026-12-18", None)
    assert (p2["libro"], p2["scadenza"]) == (None, None)  # libro inventato e data non valida tolti
    assert visto["contesto"].obiettivi == [{"id": "o1", "testo": "Imparare la LIS"}]
    assert not (tmp_path / "coda" / f"{id_nota}.json").exists()
    log = subprocess.run(["git", "-C", str(tmp_path), "log", "--format=%s"], capture_output=True, text=True).stdout
    assert log.split("\n")[:2] == ["Elaborazione", "Trascrizione"]


def test_se_haiku_fallisce_la_trascrizione_resta(tmp_path, monkeypatch):
    privata, pem, id_nota = prepara(tmp_path)
    monkeypatch.setenv("DIARIO_CHIAVE_PRIVATA", pem)
    monkeypatch.setattr(elabora, "trascrivi", lambda audio: "una giornata storta")

    def rifiuta(testo, contesto):
        raise haiku.ErroreAnalisi("Haiku non ha voluto analizzare questa nota: è rimasta nel diario così com'è.")

    monkeypatch.setattr(haiku, "analizza", rifiuta)
    assert elabora.main(tmp_path) == 0
    el = decifra_json((tmp_path / "elaborazioni" / f"{id_nota}.bin").read_bytes(), privata)
    assert el["trascrizione"] == "una giornata storta"
    assert el["proposte"] == [] and "Haiku" in el["errore"]
    assert not (tmp_path / "coda" / f"{id_nota}.json").exists()


def test_serve_whisper_solo_con_vocali(tmp_path, monkeypatch):
    privata, pem, id_nota = prepara(tmp_path)
    monkeypatch.setenv("DIARIO_CHIAVE_PRIVATA", pem)
    assert elabora.serve_whisper(tmp_path) is True
    (tmp_path / "note" / f"{id_nota}.bin").write_bytes(cifra_json({"id": id_nota, "giorno": "2026-12-14", "testo": "ciao", "media": [], "tag": []}, privata.public_key()))
    assert elabora.serve_whisper(tmp_path) is False


def test_decifra_tutto(tmp_path, monkeypatch):
    import decifra_tutto

    chiavi, _ = crea_chiavi("pw", iterazioni=1000)
    origine = tmp_path / "repo"
    origine.mkdir()
    pub = apri_privata(chiavi, "pw").public_key()
    (origine / "chiavi.json").write_text(json.dumps(chiavi))
    for c in ("note", "media", "elementi", "elaborazioni"):
        (origine / c).mkdir()
    (origine / "media" / "a1.bin").write_bytes(cifra(b"vocale", pub))
    (origine / "note" / "n1.bin").write_bytes(cifra_json({"id": "n1", "testo": "ciao", "media": [{"percorso": "media/a1.bin", "tipo": "audio", "mime": "audio/webm;codecs=opus"}]}, pub))
    monkeypatch.setattr("getpass.getpass", lambda prompt="": "pw")
    decifra_tutto.main(origine, tmp_path / "chiaro")
    assert json.loads((tmp_path / "chiaro" / "note" / "n1.json").read_text())["testo"] == "ciao"
    assert (tmp_path / "chiaro" / "media" / "a1.webm").read_bytes() == b"vocale"

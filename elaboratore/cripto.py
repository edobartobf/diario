"""Cifratura del diario, lato Action. Stesso formato di src/lib/cripto.ts (vedi lì la descrizione).

Prova incrociata con l'app (la usa test/cripto.test.ts):
    python cripto.py --prova <cartella>   legge chiavi.json, password.txt e da_js.bin, scrive da_py.bin
"""

from __future__ import annotations

import base64
import json
import os
import struct
import sys

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

MAGIA = b"DIA1"
ITERAZIONI = 600_000
_OAEP = padding.OAEP(mgf=padding.MGF1(algorithm=hashes.SHA256()), algorithm=hashes.SHA256(), label=None)


def cifra(dati: bytes, pubblica: rsa.RSAPublicKey) -> bytes:
    grezza = AESGCM.generate_key(bit_length=256)
    iv = os.urandom(12)
    avvolta = pubblica.encrypt(grezza, _OAEP)
    return MAGIA + struct.pack(">H", len(avvolta)) + avvolta + iv + AESGCM(grezza).encrypt(iv, dati, None)


def decifra(busta: bytes, privata: rsa.RSAPrivateKey) -> bytes:
    if len(busta) < 18 or busta[:4] != MAGIA:
        raise ValueError("File non cifrato dal diario")
    (n,) = struct.unpack(">H", busta[4:6])
    grezza = privata.decrypt(busta[6 : 6 + n], _OAEP)
    iv = busta[6 + n : 6 + n + 12]
    return AESGCM(grezza).decrypt(iv, busta[6 + n + 12 :], None)


def cifra_json(dati, pubblica) -> bytes:
    return cifra(json.dumps(dati, ensure_ascii=False).encode(), pubblica)


def decifra_json(busta: bytes, privata):
    return json.loads(decifra(busta, privata))


def _rsa(chiave) -> rsa.RSAPrivateKey:
    if not isinstance(chiave, rsa.RSAPrivateKey):
        raise ValueError("La chiave del diario non è RSA")
    return chiave


def carica_privata(pem: str) -> rsa.RSAPrivateKey:
    return _rsa(serialization.load_pem_private_key(pem.encode(), password=None))


def _chiave_da_password(password: str, sale: bytes, iterazioni: int) -> bytes:
    return PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sale, iterations=iterazioni).derive(password.encode())


def apri_privata(chiavi: dict, password: str) -> rsa.RSAPrivateKey:
    p = chiavi["privata"]
    k = _chiave_da_password(password, base64.b64decode(p["sale"]), p["iterazioni"])
    pkcs8 = AESGCM(k).decrypt(base64.b64decode(p["iv"]), base64.b64decode(p["dati"]), None)
    return _rsa(serialization.load_der_private_key(pkcs8, password=None))


def crea_chiavi(password: str, iterazioni: int = ITERAZIONI) -> tuple[dict, str]:
    """Restituisce (contenuto di chiavi.json, chiave privata PEM per il segreto della Action)."""
    privata = rsa.generate_private_key(public_exponent=65537, key_size=3072)
    spki = privata.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    pkcs8 = privata.private_bytes(serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    sale, iv = os.urandom(16), os.urandom(12)
    dati = AESGCM(_chiave_da_password(password, sale, iterazioni)).encrypt(iv, pkcs8, None)
    b64 = lambda b: base64.b64encode(b).decode()
    chiavi = {
        "v": 1,
        "pubblica": b64(spki),
        "privata": {"kdf": "PBKDF2-SHA256", "iterazioni": iterazioni, "sale": b64(sale), "iv": b64(iv), "dati": b64(dati)},
    }
    pem = privata.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()
    return chiavi, pem


if __name__ == "__main__" and sys.argv[1:2] == ["--prova"]:
    cartella = sys.argv[2]
    leggi = lambda nome: open(os.path.join(cartella, nome), "rb").read()
    chiavi = json.loads(leggi("chiavi.json"))
    privata = apri_privata(chiavi, leggi("password.txt").decode())
    testo = decifra(leggi("da_js.bin"), privata).decode()
    risposta = cifra(f"python ha letto: {testo}".encode(), privata.public_key())
    open(os.path.join(cartella, "da_py.bin"), "wb").write(risposta)

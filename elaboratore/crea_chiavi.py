"""Crea le chiavi del diario. Si fa UNA volta sola, nel terminale (non in chat):

    uv run --with cryptography elaboratore/crea_chiavi.py edobartobf/diario-data

Chiede la password (incollala da Bitwarden), mette la chiave privata nel segreto DIARIO_CHIAVE_PRIVATA del repo dati
(serve alla Action per trascrivere) e scrive chiavi.json nel repo: la chiave pubblica e la privata cifrata con la
password. Password e chiave privata non vengono mai stampate né salvate su disco. Serve `gh` con il login fatto.
"""

import base64
import getpass
import json
import subprocess
import sys

from cripto import apri_privata, crea_chiavi


def gh(*args: str, ingresso: str | None = None, controlla: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(["gh", *args], input=ingresso, capture_output=True, text=True, check=controlla)


def main(repo: str) -> None:
    if gh("api", f"repos/{repo}/contents/chiavi.json", controlla=False).returncode == 0:
        sys.exit("chiavi.json c'è già: rifacendo le chiavi, le note già scritte non si leggerebbero più. Mi fermo.")
    password = getpass.getpass("Password del diario (da Bitwarden): ")
    if len(password) < 12:
        sys.exit("Serve una password lunga almeno 12 caratteri.")
    if getpass.getpass("Ripetila: ") != password:
        sys.exit("Le due password non coincidono.")
    print("Creo le chiavi…")
    chiavi, pem = crea_chiavi(password)
    apri_privata(chiavi, password)  # controllo: la password apre davvero la chiave
    gh("secret", "set", "DIARIO_CHIAVE_PRIVATA", "--repo", repo, ingresso=pem)
    contenuto = base64.b64encode((json.dumps(chiavi, indent=2) + "\n").encode()).decode()
    gh("api", "-X", "PUT", f"repos/{repo}/contents/chiavi.json", "-f", "message=Chiavi del diario", "-f", f"content={contenuto}")
    print(f"Fatto: chiavi.json è in {repo} e la chiave privata è nel segreto DIARIO_CHIAVE_PRIVATA.")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "edobartobf/diario-data")

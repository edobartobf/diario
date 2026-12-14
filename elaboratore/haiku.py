"""Analisi di una nota con Claude Haiku 5.5 (output strutturato): testo ripulito, tag e proposte per le liste."""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass, field
from typing import Literal, Optional

import anthropic
from pydantic import BaseModel, Field

MODELLO = "claude-haiku-5-5"


class ErroreAnalisi(Exception):
    """Messaggio da mostrare nell'app: la nota resta nel diario, mancano solo le proposte."""


class PropostaH(BaseModel):
    tipo: Literal["da_fare", "obiettivo", "regalo", "nota_libro"]
    testo: str = Field(description="Breve. da_fare: azione all'infinito ('Chiamare il dentista'). obiettivo: 'Imparare la lingua dei segni'. regalo: la cosa ('Libro di fotografia'). nota_libro: il pensiero sul libro con le sue parole.")
    per_chi: Optional[str] = Field(description="Solo regalo: il nome della persona come lo dice lui; 'me' se è una cosa che vorrebbe per sé. Altrimenti null.")
    libro: Optional[str] = Field(description="Solo nota_libro: id del libro preso dall'elenco. Altrimenti null.")
    punto: Optional[str] = Field(description="Solo nota_libro: dove nel libro, se lo dice ('cap. 54', 'p. 212'). Altrimenti null.")
    scadenza: Optional[str] = Field(description="Solo da_fare: data AAAA-MM-GG se dice entro quando ('venerdì', 'domani'), calcolata dal giorno della nota. Altrimenti null.")
    obiettivo: Optional[str] = Field(description="Solo da_fare: id di un obiettivo aperto di cui questa azione è un passo. Altrimenti null.")


class Analisi(BaseModel):
    testo_pulito: str
    tag: list[str]
    proposte: list[PropostaH]


ISTRUZIONI = """Sei l'assistente del diario personale di Edoardo. Ricevi una sua nota: spesso è un vocale trascritto \
automaticamente, un flusso libero di pensieri ("liberazione mentale"), a volte un testo scritto. Il diario è privato: \
contiene anche sfoghi, tristezze e cattiverie, ed è giusto così.

Restituisci:

1. testo_pulito: la stessa nota scritta bene, in prima persona, con le sue parole e il suo tono. Togli esitazioni, \
ripetizioni e intercalari ("ehm", "cioè cioè", "niente"), metti la punteggiatura e dividi in paragrafi. Correggi gli \
errori evidenti della trascrizione automatica, soprattutto nomi di persone e titoli di libri (usa l'elenco dei libri). \
Non riassumere, non aggiungere niente, non addolcire le parole dure, non giudicare.

2. proposte: le cose che vorrà ritrovare nelle sue liste. Una proposta per cosa, nell'ordine in cui le dice.
- da_fare: azioni concrete e circoscritte (telefonare, comprare, prenotare, sistemare, scrivere a qualcuno). \
Se un'azione è un passo verso uno degli obiettivi aperti, metti il suo id in "obiettivo".
- obiettivo: cose a lungo respiro, che non si fanno in un giorno: imparare, cambiare un'abitudine, un progetto \
personale, un sogno. Non riproporre un obiettivo già aperto.
- regalo: idee regalo per una persona (per_chi = il nome) o cose che vorrebbe per sé (per_chi = "me").
- nota_libro: un pensiero su uno dei libri dell'elenco (libro = il suo id; punto = capitolo o pagina se li dice).
Non proporre stati d'animo, sfoghi, ricordi o riflessioni generali: quelli restano nel diario e basta. Non proporre \
cose già presenti tra i da fare aperti. Se non c'è niente da proporre, la lista è vuota: è il caso più comune.

3. tag: da 0 a 3 temi della nota, una parola minuscola ciascuno (es. lavoro, famiglia, scout, salute, soldi, \
lettura). Riusa i tag già in uso quando calzano."""


@dataclass
class Contesto:
    giorno: str
    libri: list[dict] = field(default_factory=list)
    obiettivi: list[dict] = field(default_factory=list)
    da_fare: list[str] = field(default_factory=list)
    persone: list[str] = field(default_factory=list)
    tag: list[str] = field(default_factory=list)
    libro_nota: Optional[dict] = None


GIORNI = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"]


def _richiesta(testo: str, c: Contesto) -> str:
    giorno = dt.date.fromisoformat(c.giorno)
    righe = [f"Giorno della nota: {c.giorno}, {GIORNI[giorno.weekday()]}"]
    righe.append("Libri (id | titolo | autore | scaffale):")
    righe += [f"- {l['id']} | {l['titolo']} | {l.get('autore', '')} | {l['scaffale']}" for l in c.libri] or ["(nessuno)"]
    righe.append("Obiettivi aperti (id | testo):")
    righe += [f"- {o['id']} | {o['testo']}" for o in c.obiettivi] or ["(nessuno)"]
    righe.append("Da fare aperti:")
    righe += [f"- {t}" for t in c.da_fare] or ["(nessuno)"]
    righe.append(f"Persone dei regali: {', '.join(c.persone) or '(nessuna)'}")
    righe.append(f"Tag già in uso: {', '.join(c.tag) or '(nessuno)'}")
    if c.libro_nota:
        righe.append(f"La nota è già collegata al libro «{c.libro_nota['titolo']}»: per questo libro non serve una nota_libro.")
    return "\n".join(righe) + f"\n\n<nota>\n{testo}\n</nota>"


def analizza(testo: str, contesto: Contesto, client: anthropic.Anthropic | None = None) -> Analisi:
    client = client or anthropic.Anthropic()
    try:
        risposta = client.messages.parse(
            model=MODELLO,
            max_tokens=16000,
            system=ISTRUZIONI,
            output_config={"effort": "medium"},
            messages=[{"role": "user", "content": _richiesta(testo, contesto)}],
            output_format=Analisi,
        )
    except anthropic.AuthenticationError as e:
        raise ErroreAnalisi("La chiave Anthropic non è valida: controlla il segreto ANTHROPIC_API_KEY del repo dati.") from e
    except anthropic.PermissionDeniedError as e:
        raise ErroreAnalisi("La chiave Anthropic non ha accesso al modello o il tetto di spesa è stato raggiunto.") from e
    except anthropic.RateLimitError as e:
        raise ErroreAnalisi("Troppe richieste all'AI in questo momento: le proposte per questa nota non ci sono.") from e
    except anthropic.BadRequestError as e:
        if any(p in str(e).lower() for p in ("credit", "billing")):
            raise ErroreAnalisi("Credito Anthropic esaurito o tetto di spesa raggiunto.") from e
        raise ErroreAnalisi("L'AI ha rifiutato la richiesta: le proposte per questa nota non ci sono.") from e
    except anthropic.APIError as e:
        raise ErroreAnalisi("L'AI non ha risposto: le proposte per questa nota non ci sono.") from e

    if risposta.stop_reason == "refusal":
        raise ErroreAnalisi("Haiku non ha voluto analizzare questa nota: è rimasta nel diario così com'è.")
    if risposta.stop_reason == "max_tokens" or risposta.parsed_output is None:
        raise ErroreAnalisi("La nota è troppo lunga da analizzare tutta insieme: trascrizione salvata, proposte assenti.")
    a = risposta.parsed_output
    correggi(a, contesto)
    return a


def correggi(a: Analisi, c: Contesto) -> None:
    """Toglie i riferimenti inventati: id di libri e obiettivi che non esistono, date non valide."""
    libri = {l["id"] for l in c.libri}
    obiettivi = {o["id"] for o in c.obiettivi}
    for p in a.proposte:
        p.testo = p.testo.strip()
        if p.tipo != "regalo":
            p.per_chi = None
        elif not (p.per_chi or "").strip():
            p.per_chi = "me"
        if p.tipo != "nota_libro" or p.libro not in libri:
            p.libro = None
        if p.tipo != "nota_libro":
            p.punto = None
        if p.tipo != "da_fare" or p.obiettivo not in obiettivi:
            p.obiettivo = None
        try:
            if p.scadenza:
                dt.date.fromisoformat(p.scadenza)
        except ValueError:
            p.scadenza = None
        if p.tipo != "da_fare":
            p.scadenza = None
    a.proposte = [p for p in a.proposte if p.testo]
    a.tag = list(dict.fromkeys(t.strip().lstrip("#").lower() for t in a.tag if t.strip()))[:3]

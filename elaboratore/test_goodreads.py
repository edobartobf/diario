import goodreads

FEED = b"""<?xml version="1.0"?><rss version="2.0"><channel>
<item><title>Il deserto dei Tartari</title><book_id>123</book_id><author_name>Dino Buzzati</author_name>
<book_large_image_url>https://i.gr-assets.com/images/S/compressed.photo/books/1/123._SY475_.jpg</book_large_image_url>
<user_read_at></user_read_at></item>
<item><title>Howling Dark (The Sun Eater, #2)</title><book_id>456</book_id><author_name>Christopher Ruocchio</author_name>
<book_large_image_url>https://s.gr-assets.com/assets/nophoto/book/111x148.png</book_large_image_url><user_read_at/></item>
</channel></rss>"""

LETTI = b"""<rss><channel><item><title>Siddharta</title><book_id>789</book_id><author_name>Hermann Hesse</author_name>
<user_read_at>Tue, 20 Oct 2026 00:00:00 -0700</user_read_at></item></channel></rss>"""


def test_voci_e_copertine():
    v = goodreads.voci(FEED)
    assert [x["goodreads"] for x in v] == ["123", "456"]
    assert v[0]["copertina"] == "https://i.gr-assets.com/images/S/compressed.photo/books/1/123.jpg"
    assert v[1]["copertina"] is None
    assert goodreads.voci(LETTI)[0]["letto_il"] == "2026-10-20"


def test_aggiorna_inizia_e_finisce():
    libri = [
        {"id": "a", "titolo": "Siddharta", "autore": "Hesse", "scaffale": "sto-leggendo", "aggiunto_il": "x"},
        {"id": "b", "titolo": "Il deserto dei tartari", "autore": "Buzzati", "scaffale": "sto-leggendo", "aggiunto_il": "x"},
    ]
    cambi = goodreads.aggiorna(libri, goodreads.voci(FEED), goodreads.voci(LETTI), "2026-12-14")
    assert libri[0]["scaffale"] == "letto" and libri[0]["letto_il"] == "2026-10-20"
    assert libri[1]["goodreads"] == "123" and libri[1]["copertina"].endswith("123.jpg")  # trovato per titolo
    assert libri[2]["titolo"].startswith("Howling Dark") and libri[2]["scaffale"] == "sto-leggendo"
    assert len(cambi) == 2
    # una seconda volta non cambia niente
    assert goodreads.aggiorna(libri, goodreads.voci(FEED), goodreads.voci(LETTI), "2026-12-14") == []


def test_url_scaffale():
    u = goodreads.url_scaffale("https://www.goodreads.com/review/list_rss/1?key=abc&shelf=%23ALL%23", "read")
    assert "key=abc" in u and "shelf=read" in u and "per_page=100" in u


def test_titolo_con_serie_e_risposta_non_valida():
    libri = [{"id": "x", "titolo": "Howling Dark", "autore": "Ruocchio", "scaffale": "sto-leggendo", "aggiunto_il": "x"}]
    goodreads.aggiorna(libri, goodreads.voci(FEED), [], "2026-12-14")
    assert len([l for l in libri if goodreads.titolo_base(l["titolo"]) == "howling dark"]) == 1
    import pytest
    with pytest.raises(goodreads.FeedNonValido):
        goodreads.voci(b"")

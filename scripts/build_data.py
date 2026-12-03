"""Buduje czyste dane miesięczne z plików BADAM.

Użycie:
    python3 projekt/scripts/build_data.py

Wejście:  wszystkie pliki *.xlsx z folderu "Dane miesięczne" (pomija pliki tymczasowe ~$).
Wyjście:  projekt/data/<temat>.csv  (format długi: seria, rok, miesiac, wartosc)
          projekt/data/data.json i projekt/docs/data.json (to samo dla strony www)

Aktualizacja: wrzuć nowy plik BADAM do "Dane miesięczne" i uruchom skrypt ponownie.
Gdy w nowym pliku zmieni się nazwa wiersza, dopisz ją do SERIE poniżej.
"""
import csv
import datetime
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "Dane miesięczne"
OUT = ROOT / "projekt" / "data"
WEB = ROOT / "projekt" / "docs"  # folder publikowany na GitHub Pages

MIESIACE = {"styczeń": 1, "luty": 2, "marzec": 3, "kwiecień": 4, "maj": 5, "czerwiec": 6,
            "lipiec": 7, "sierpień": 8, "wrzesień": 9, "październik": 10, "listopad": 11, "grudzień": 12}

# temat -> lista (id_serii, etykieta, fragment nazwy jednostki, warianty nazwy wiersza)
SERIE = {
    "sluby": [
        ("wszystkie", "Wszystkie śluby", "Urząd Stanu Cywilnego", ["Małżeństwa w tym:"]),
        ("cywilne", "Śluby cywilne", "Urząd Stanu Cywilnego", ["małżeństwa cywilne"]),
        ("konkordatowe", "Śluby konkordatowe", "Urząd Stanu Cywilnego", ["małżeństwa konkordatowe"]),
        ("poza_usc", "Śluby cywilne poza lokalem USC", "Urząd Stanu Cywilnego", ["Śluby poza lokalem USC"]),
    ],
    "lotnisko": [
        ("pasazerowie", "Pasażerowie ogółem", "Port Lotniczy", ["Liczba pasażerów ogółem"]),
    ],
    "straz_miejska": [
        ("ruch_drogowy", "Zagrożenia w ruchu drogowym", "Straży Miejskiej", ["zagrożenia w ruchu drogowym"]),
        ("zycie_zdrowie", "Zagrożenia życia i zdrowia", "Straży Miejskiej", ["zagrożenia życia i zdrowia"]),
        ("srodowisko_odpady", "Ochrona środowiska i gospodarka odpadami", "Straży Miejskiej", ["ochrona środowiska i gospodarka odpadami"]),
        ("porzadek", "Zakłócenia porządku publicznego", "Straży Miejskiej", ["zakłócenia porządku publicznego"]),
        ("zwierzeta", "Zwierzęta", "Straży Miejskiej", ["zwierzęta"]),
        ("awarie", "Awarie techniczne", "Straży Miejskiej", ["awarie techniczne"]),
        ("pozarowe", "Zagrożenia pożarowe (katastrofy)", "Straży Miejskiej", ["zagrożenia pożarowe (katastrofy)"]),
        ("pozostale", "Pozostałe naruszenia", "Straży Miejskiej", ["pozostałe naruszenia"]),
    ],
}


# Ręczne korekty oczywistych błędów w źródle: (temat, seria, rok, miesiąc) -> (nowa wartość, uzasadnienie).
# Każda korekta trafia do kolumny "korekta" w CSV i jest wypisywana przy uruchomieniu.
KOREKTY = {
    ("sluby", "konkordatowe", 2025, 5): (30, "Poprawione na 30 = wszystkie (99) − cywilne (69); "
                                            "jedyny miesiąc, w którym części nie sumowały się do całości."),
}


def sprawdz_sumy(temat, rekordy):
    """Śluby: cywilne + konkordatowe powinny dawać wszystkie."""
    if temat != "sluby":
        return
    d = {(r["seria"], r["rok"], r["miesiac"]): r["wartosc"] for r in rekordy}
    for (s, y, m), v in d.items():
        if s == "wszystkie" and d.get(("cywilne", y, m), 0) + d.get(("konkordatowe", y, m), 0) != v:
            print(f"UWAGA sumy {m:02}.{y}: wszystkie={v}, cywilne+konkordatowe="
                  f"{d.get(('cywilne', y, m), 0) + d.get(('konkordatowe', y, m), 0)}")


def norm(s):
    return re.sub(r"\s+", " ", str(s or "")).strip().lower()


def naglowek(h):
    if isinstance(h, datetime.datetime):
        return h.year, h.month
    if isinstance(h, str):
        m = re.match(r"\s*(\S+)\s+(\d{4})", h.lower())
        if m and m.group(1) in MIESIACE:
            return int(m.group(2)), MIESIACE[m.group(1)]
    return None


def liczba(v):
    """Liczby bywają tekstem ze spacjami ('232 286', '\\n318 300')."""
    if isinstance(v, (int, float)):
        return v
    if isinstance(v, str):
        c = re.sub(r"[\s ]", "", v).replace(",", ".")
        if re.fullmatch(r"-?\d+(\.\d+)?", c):
            f = float(c)
            return int(f) if f.is_integer() else f
    return None


def wczytaj():
    import openpyxl
    wiersze = []  # (jednostka, temat, {(rok, mies): wartosc}, plik)
    for plik in sorted(SRC.glob("*.xlsx")):
        if plik.name.startswith("~$"):
            continue
        ws = openpyxl.load_workbook(plik, read_only=True, data_only=True).worksheets[0]
        rows = list(ws.iter_rows(values_only=True))
        hdr = [naglowek(h) for h in rows[0]]
        jednostka = None
        for r in rows[1:]:
            if r[0]:
                jednostka = r[0]
            if not r[1]:
                continue
            vals = {h: liczba(v) for h, v in zip(hdr, r) if h and liczba(v) is not None}
            wiersze.append((norm(jednostka), norm(r[1]), vals, plik.name))
    return wiersze


def main():
    wiersze = wczytaj()
    OUT.mkdir(parents=True, exist_ok=True)
    wynik = {}
    for temat, serie in SERIE.items():
        rekordy = []
        for sid, etykieta, jedn, warianty in serie:
            dane = {}
            for j, t, vals, plik in wiersze:
                if norm(jedn) in j and t in [norm(w) for w in warianty]:
                    for k, v in vals.items():
                        if k in dane and dane[k] != v:
                            print(f"UWAGA {temat}/{sid} {k}: {dane[k]} vs {v} ({plik})")
                        dane[k] = v
            if not dane:
                print(f"BRAK DANYCH: {temat}/{sid}")
            for (y, m), v in sorted(dane.items()):
                rek = {"seria": sid, "etykieta": etykieta, "rok": y, "miesiac": m, "wartosc": v, "korekta": ""}
                kor = KOREKTY.get((temat, sid, y, m))
                if kor:
                    print(f"KOREKTA {temat}/{sid} {m:02}.{y}: {v} -> {kor[0]} ({kor[1]})")
                    rek["wartosc"], rek["korekta"] = kor[0], f"W źródle: {v}. {kor[1]}"
                rekordy.append(rek)
        sprawdz_sumy(temat, rekordy)
        with open(OUT / f"{temat}.csv", "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=["seria", "etykieta", "rok", "miesiac", "wartosc", "korekta"])
            w.writeheader()
            w.writerows(rekordy)
        wynik[temat] = rekordy
        ostatni = max((r["rok"], r["miesiac"]) for r in rekordy)
        print(f"{temat}: {len(rekordy)} rekordów, ostatni miesiąc {ostatni[1]:02}.{ostatni[0]}")
    for folder in (OUT, WEB):
        folder.mkdir(parents=True, exist_ok=True)
        with open(folder / "data.json", "w", encoding="utf-8") as f:
            json.dump(wynik, f, ensure_ascii=False)


if __name__ == "__main__":
    main()

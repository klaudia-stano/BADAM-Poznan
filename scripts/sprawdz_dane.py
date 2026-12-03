"""Sprawdza pliki danych przed wysłaniem na GitHub.

Użycie (z folderu projekt):
    python3 scripts/sprawdz_dane.py

Strona czyta pliki docs/dane/*.csv bezpośrednio – ten skrypt niczego nie zmienia, tylko wypisuje problemy:
- zły format wiersza, brak liczby, liczba ujemna,
- powtórzony miesiąc albo luka między miesiącami,
- śluby: cywilne + konkordatowe ≠ wszystkie, poza USC > wszystkie.
"""
import csv
import sys
from pathlib import Path

DANE = Path(__file__).resolve().parents[1] / "docs" / "dane"
PLIKI = {  # plik -> kolumny z liczbami
    "sluby.csv": ["wszystkie", "cywilne", "konkordatowe", "poza_usc"],
    "lotnisko.csv": ["pasazerowie"],
}


def sprawdz(nazwa, kolumny):
    bledy = []
    with open(DANE / nazwa, encoding="utf-8-sig", newline="") as f:
        wiersze = list(csv.DictReader(f, delimiter=";"))
    brak = [k for k in ["rok", "miesiac", *kolumny] if k not in (wiersze[0] if wiersze else {})]
    if brak:
        return [f"brak kolumn: {', '.join(brak)} (separator to średnik ;)"]

    widziane, dane = set(), {}
    for nr, w in enumerate(wiersze, start=2):  # nr linii w pliku (1 = nagłówek)
        try:
            rok, mies = int(w["rok"]), int(w["miesiac"])
            assert 1 <= mies <= 12
        except (ValueError, TypeError, AssertionError):
            bledy.append(f"linia {nr}: zły rok/miesiąc ({w['rok']};{w['miesiac']})")
            continue
        if (rok, mies) in widziane:
            bledy.append(f"linia {nr}: miesiąc {mies:02}.{rok} jest w pliku drugi raz")
        widziane.add((rok, mies))
        wart = {}
        for k in kolumny:
            tekst = (w[k] or "").replace(" ", "").replace(" ", "")
            if not tekst.isdigit():
                bledy.append(f"linia {nr} ({mies:02}.{rok}): „{k}” = „{w[k]}” – to nie jest liczba całkowita ≥ 0")
            else:
                wart[k] = int(tekst)
        dane[(rok, mies)] = wart

        if nazwa == "sluby.csv" and len(wart) == len(kolumny):
            if wart["cywilne"] + wart["konkordatowe"] != wart["wszystkie"]:
                bledy.append(f"linia {nr} ({mies:02}.{rok}): cywilne + konkordatowe = "
                             f"{wart['cywilne'] + wart['konkordatowe']}, a wszystkie = {wart['wszystkie']}")
            if wart["poza_usc"] > wart["wszystkie"]:
                bledy.append(f"linia {nr} ({mies:02}.{rok}): poza USC ({wart['poza_usc']}) > wszystkie")

    if widziane:
        pierwszy, ostatni = min(widziane), max(widziane)
        r, m = pierwszy
        while (r, m) < ostatni:
            m += 1
            if m == 13:
                r, m = r + 1, 1
            if (r, m) not in widziane:
                bledy.append(f"brakuje miesiąca {m:02}.{r}")
        print(f"{nazwa}: {len(widziane)} miesięcy, od {pierwszy[1]:02}.{pierwszy[0]} do {ostatni[1]:02}.{ostatni[0]}")
    return bledy


def main():
    wszystkie_bledy = 0
    for nazwa, kolumny in PLIKI.items():
        bledy = sprawdz(nazwa, kolumny)
        for b in bledy:
            print(f"  ✗ {nazwa}: {b}")
        if not bledy:
            print(f"  ✓ {nazwa}: bez błędów")
        wszystkie_bledy += len(bledy)
    sys.exit(1 if wszystkie_bledy else 0)


if __name__ == "__main__":
    main()

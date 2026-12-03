# Śluby poza lokalem USC w Poznaniu – sezonowość

Interaktywna grafika (D3.js) do wyzwania Klubu Języka Danych × Urząd Miasta Poznania (Badam).

- Strona: `docs/index.html` (publikowana przez GitHub Pages z folderu `docs`)
- Animacja do nagrania GIF/MP4: ta sama strona z dopiskiem `?nagranie=1`
- Dane: Urząd Stanu Cywilnego w Poznaniu, za: badam.poznan.pl (dane miesięczne)

## Pliki

| Plik | Co to jest |
|---|---|
| `docs/dane/sluby.csv` | dane do wykresu – jeden wiersz na miesiąc, uzupełniany ręcznie |
| `docs/dane/lotnisko.csv` | pasażerowie Ławicy – na drugi wykres |
| `docs/index.html` | strona: wykres, animacja, eksport PNG, opis alternatywny, tabela |
| `scripts/sprawdz_dane.py` | sprawdza CSV przed wysłaniem (niczego nie zmienia) |

## Aktualizacja (np. dane za październik i listopad)

1. Otwórz `docs/dane/sluby.csv` (Excel, Numbers albo edytor tekstu) i dopisz na końcu wiersze:
   ```
   2026;10;wszystkie;cywilne;konkordatowe;poza_usc;uwagi
   2026;11;…
   ```
   Separator to średnik. Kolumna `uwagi` może być pusta (ale bez średników w treści).
2. Sprawdź dane: `python3 scripts/sprawdz_dane.py`
   (wyłapie powtórzony albo brakujący miesiąc, tekst zamiast liczby, cywilne + konkordatowe ≠ wszystkie).
3. Wyślij: `git add -A && git commit -m "Dane za X–XI 2026" && git push`

Aktualizują się same: linie, legenda „dane do …”, 77% w adnotacji, podpis rekordu, opis alternatywny i tabela.
W styczniu nowego roku wyróżniony (czerwony) będzie nowy rok z jednym miesiącem – żeby dalej wyróżniać poprzedni,
wpisz go w `ROK_WYROZNIONY` na początku skryptu w `docs/index.html`. Tytuł i podtytuł sprawdź ręcznie.

Opracowanie: Klaudia Stano | jezykdanych.pl

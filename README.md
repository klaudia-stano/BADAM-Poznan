# Śluby poza lokalem USC w Poznaniu – sezonowość

Interaktywna grafika (D3.js) do wyzwania Klubu Języka Danych × Urząd Miasta Poznania (Badam).

- Strona: `docs/index.html` (publikowana przez GitHub Pages z folderu `docs`)
- Animacja do nagrania GIF/MP4: ta sama strona z dopiskiem `?nagranie=1`
- Dane: Urząd Stanu Cywilnego w Poznaniu, za: badam.poznan.pl (dane miesięczne)

## Aktualizacja danych

1. Wrzuć nowy plik BADAM z danymi miesięcznymi do folderu `Dane miesięczne` (obok folderu `projekt`).
2. Uruchom: `python3 projekt/scripts/build_data.py`
   - skrypt czyści liczby zapisane jako tekst, łączy pliki i zapisuje `data/*.csv` oraz `docs/data.json`;
   - wypisuje ostrzeżenia, gdy cywilne + konkordatowe ≠ wszystkie, i stosuje ręczne korekty z listy `KOREKTY`.
3. Wgraj zmieniony `docs/data.json` do repozytorium – strona przeliczy się sama.

Aktualizują się automatycznie: linie, rok wyróżniony na czerwono, „dane do …”, 77% w adnotacji, podpis rekordu,
opis alternatywny i tabela. Ręcznie trzeba sprawdzić: tytuł i podtytuł.

Opracowanie: Klaudia Stano | jezykdanych.pl

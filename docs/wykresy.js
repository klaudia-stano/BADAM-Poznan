// =====================================================================================
// USTAWIENIA
// =====================================================================================
const ROK_WYROZNIONY = null;      // null = ostatni dostępny okres w danych
const SEZON = [6, 7, 8, 9];       // czerwiec–wrzesień (tło na wykresie 3, „lato” na wykresie 2)
const ZIMA = [12, 1, 2, 3];       // grudzień–marzec („zima” na wykresie 2)
const RYS = 1600, PRZERWA = 800;  // animacja: czas rysowania jednego roku i pauza po nim (ms)

// =====================================================================================
// WSPÓLNE NARZĘDZIA
// =====================================================================================
const NB = "\u00a0";
const MIESIACE = d3.range(1, 13);
const MIES_KROTKO = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
const MIES_PELNE = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
const MIES_DOPELNIACZ = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
const MIES_MIEJSCOWNIK = ["w styczniu", "w lutym", "w marcu", "w kwietniu", "w maju", "w czerwcu", "w lipcu", "w sierpniu", "we wrześniu", "w październiku", "w listopadzie", "w grudniu"];
const MIES_RZYMSKIE = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const fmt = n => Math.round(n).toLocaleString("pl-PL");                       // 536154 → „536 154”
const fmtMln = n => (n / 1e6).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const slub = n => n === 1 ? "ślub" : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? "śluby" : "ślubów";
const NAGRANIE = new URLSearchParams(location.search).get("nagranie");      // null | "lawica" | "sluby"

// Wczytanie CSV z Excela
const wczytaj = plik => Promise.all([d3.text(plik), document.fonts.ready])
  .then(([t]) => d3.dsvFormat(";").parse(t.replace(/^\uFEFF/, "")));
const liczba = s => (s ?? "").trim() === "" ? undefined : +s.replace(/\s/g, "");

// Komunikat w miejscu wykresu, gdy danych nie da się wczytać albo narysować (zamiast pustej karty)
const bladDanych = nr => e => {
  console.error(`Wykres ${nr}:`, e);
  document.getElementById(`wykres${nr}`).innerHTML = '<p class="blad">Nie udało się wczytać danych do wykresu. Spróbuj odświeżyć stronę.</p>';
};

// Rozmiar kart: na stronie najwyżej 600 px szerokości i w wysokości okna; w trybie nagrania – całe okno
function dopasujKarty() {
  const szer = NAGRANIE ? Math.min(innerWidth, innerHeight * 0.8)
                        : Math.min(document.querySelector("main").clientWidth - 32, 600, (innerHeight - 40) * 0.8);
  document.querySelectorAll(".ramka").forEach(r => {
    r.style.width = Math.floor(szer) + "px";
    r.style.height = Math.floor(szer * 1.25) + "px";
    r.querySelector(".karta").style.transform = `scale(${szer / 1080})`;
  });
}
if (NAGRANIE) {
  document.body.classList.add("nagranie");
  document.getElementById(NAGRANIE === "lawica" ? "grafika1" : "grafika3").classList.add("nagrywana");
}
dopasujKarty();
addEventListener("resize", dopasujKarty);

// Pusty wykres: SVG, skala X (miesiące) i podpisy miesięcy – wspólne dla wszystkich wykresów
function uklad(nr, lewyMargines = 80) {
  const kont = document.getElementById(`wykres${nr}`);
  const W = 952, H = kont.clientHeight || 700, m = { top: 30, right: 20, bottom: 64, left: lewyMargines };
  const w = W - m.left - m.right, h = H - m.top - m.bottom;
  const x = d3.scalePoint().domain(MIESIACE).range([0, w]).padding(0.3);
  const svg = d3.select(kont).insert("svg", ".dymek").attr("width", W).attr("height", H).attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img").attr("aria-labelledby", `tytul${nr}`).attr("aria-describedby", `opis${nr}`).attr("tabindex", 0)
    .attr("font-family", "Open Sans, Arial, sans-serif");
  const g = svg.append("g").attr("transform", `translate(${m.left},${m.top})`);
  g.append("g").selectAll("text").data(MIESIACE).join("text").attr("x", x).attr("y", h + 46).attr("text-anchor", "middle")
    .attr("font-size", 30).attr("fill", "var(--tekst-2)").text(d => MIES_KROTKO[d - 1]);
  return { nr, svg, g, x, w, h, m, krok: x.step() };
}

// Oś Y: poziome linie siatki (pod wszystkim) i etykiety
function osY(u, y, ticks, format) {
  u.g.insert("g", ":first-child").selectAll("line").data(ticks).join("line").attr("x2", u.w).attr("y1", y).attr("y2", y)
    .attr("stroke", d => d === 0 ? "var(--tekst-2)" : "var(--siatka)").attr("stroke-width", d => d === 0 ? 2 : 1.5);
  u.g.append("g").selectAll("text").data(ticks).join("text").attr("x", -16).attr("y", y).attr("dy", "0.35em")
    .attr("text-anchor", "end").attr("font-size", 30).attr("fill", "var(--tekst-2)").text(format);
}

// Tekst wielowierszowy w SVG; wiersz = lista kawałków [tekst, grubość, kolor].
// odGory: y to górna krawędź bloku (adnotacje); inaczej y to środek pierwszej linijki (podpisy przy punktach).
function tekstSVG(rodzic, x, y, wiersze, { rozmiar = 26, kotwica = "start", kolor = "var(--tekst)", obwodka = false, odGory = false } = {}) {
  const t = rodzic.append("text").attr("y", y).attr("text-anchor", kotwica).attr("font-size", rozmiar).attr("fill", kolor);
  if (obwodka) t.attr("paint-order", "stroke").attr("stroke", "#fff").attr("stroke-width", 8).attr("stroke-linejoin", "round");
  wiersze.forEach((wiersz, i) => {
    const ts = t.append("tspan").attr("x", x).attr("dy", i ? "1.3em" : odGory ? "0.9em" : "0.35em");
    wiersz.forEach(([cz, waga, kol]) => ts.append("tspan").attr("font-weight", waga || 400).attr("fill", kol || null).text(cz));
  });
  return t;
}

// Dymek z pionową linią: mysz, dotyk i klawiatura (strzałki, Esc). Zwraca funkcję chowającą dymek.
function dymek(u, trescHTML, kropki = () => []) {
  const el = d3.select(`#dymek${u.nr}`);
  const kursor = u.g.append("line").attr("y2", u.h).attr("stroke", "var(--tekst)").attr("stroke-width", 2)
    .attr("stroke-dasharray", "6 6").style("display", "none");
  const gKropki = u.g.append("g");
  let aktywny = null;
  const pokaz = mm => {
    if (u.animacjaTrwa) return;
    aktywny = mm;
    const xx = u.x(mm);
    kursor.attr("x1", xx).attr("x2", xx).style("display", null);
    gKropki.style("display", null).selectAll("circle").data(kropki(mm)).join("circle")
      .attr("cx", xx).attr("cy", d => d.y).attr("r", d => d.r).attr("fill", d => d.kolor).attr("stroke", "#fff").attr("stroke-width", 3);
    el.html(trescHTML(mm)).style("display", "block");
    const dw = el.node().offsetWidth;
    el.style("left", (u.m.left + xx + (xx > u.w / 2 ? -dw - 28 : 28)) + "px").style("top", (u.m.top + 20) + "px");
  };
  const ukryj = () => { aktywny = null; kursor.style("display", "none"); gKropki.style("display", "none"); el.style("display", "none"); };
  u.g.append("rect").attr("x", -u.krok / 2).attr("width", u.w + u.krok / 2).attr("height", u.h).attr("fill", "transparent")
    .on("pointermove", e => pokaz(d3.least(MIESIACE, mm => Math.abs(u.x(mm) - d3.pointer(e)[0]))))
    .on("pointerleave", ukryj);
  u.svg.on("keydown", e => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const krok = e.key === "ArrowRight" ? 1 : -1;
      pokaz(Math.min(12, Math.max(1, (aktywny ?? (krok > 0 ? 0 : 13)) + krok)));
    } else if (e.key === "Escape") ukryj();
  }).on("blur", ukryj);
  return ukryj;
}

// Tabela pod wykresem; wiersz = [etykieta, ...wartości]; z przypisem ostatni wiersz (suma) jest pogrubiony
function tabela(nr, opis, naglowki, wiersze, przypis) {
  const t = d3.select(`#tabela${nr}`);
  t.append("caption").text(opis);
  t.append("thead").append("tr").selectAll("th").data(naglowki).join("th").attr("scope", "col")
    .attr("class", (d, i) => i ? "liczba" : null).text(d => d);
  const tb = t.append("tbody");
  wiersze.forEach(([etykieta, ...wartosci], i) => {
    const tr = tb.append("tr").style("font-weight", przypis && i === wiersze.length - 1 ? 700 : null);
    tr.append("th").attr("scope", "row").text(etykieta);
    wartosci.forEach(v => tr.append("td").text(v));
  });
  if (przypis) t.append("tfoot").append("tr").append("td").attr("colspan", naglowki.length).style("text-align", "left").text(przypis);
}

// =====================================================================================
// WYKRES LINIOWY LAT (wykres 1 i 3): szare lata, bieżący rok na czerwono, animacja
// =====================================================================================
function wykresLat({ nr, plik, kolumna, jednostka, lewyMargines, maxY, formatY, tloSezonu, teksty, podpisy, dodatki, opis }) {
  return wczytaj(plik).then(wiersze => {
    const rekordy = wiersze.map(w => ({ rok: +w.rok, miesiac: +w.miesiac, wartosc: liczba(w[kolumna]) })).filter(d => d.wartosc !== undefined);
    const biezacy = ROK_WYROZNIONY ?? d3.max(rekordy, d => d.rok);
    const lata = [...new Set(rekordy.map(d => d.rok))].filter(r => r <= biezacy).sort();
    const poprzednie = lata.slice(0, -1);
    const mapa = new Map(rekordy.map(d => [`${d.rok}-${d.miesiac}`, d.wartosc]));
    const v = (r, m) => mapa.get(`${r}-${m}`);
    const sumaRoku = (r, mies = MIESIACE) => d3.sum(mies, m => v(r, m) ?? 0);
    const ostatniM = d3.max(rekordy.filter(d => d.rok === biezacy), d => d.miesiac);
    const pelne = poprzednie.filter(r => MIESIACE.every(m => v(r, m) !== undefined));

    document.getElementById(`leg-poprzednie${nr}`).textContent = `lata ${poprzednie[0]}–${poprzednie[poprzednie.length - 1]}`;
    document.getElementById(`leg-biezacy${nr}`).textContent = `${biezacy} (dane do${NB}${MIES_DOPELNIACZ[ostatniM - 1]})`;

    teksty?.({ pelne, sumaRoku });   // teksty karty wyliczane z danych – przed rysowaniem, bo zmieniają miejsce na wykres

    const u = uklad(nr, lewyMargines);
    const y = d3.scaleLinear().domain([0, maxY(d3.max(rekordy.filter(d => d.rok <= biezacy), d => d.wartosc))]).range([u.h, 0]);
    const dane = { rekordy, lata, biezacy, poprzednie, pelne, v, sumaRoku, ostatniM, u, y };
    if (tloSezonu) u.g.append("rect").attr("x", u.x(SEZON[0]) - u.krok / 2).attr("width", u.x(SEZON.at(-1)) - u.x(SEZON[0]) + u.krok)
      .attr("height", u.h).attr("fill", "var(--sezon)");
    osY(u, y, y.ticks(6), formatY);

    // linie lat
    const linia = d3.line().x(d => u.x(d.m)).y(d => y(d.v)).defined(d => d.v !== undefined);
    const punkty = r => MIESIACE.map(m => ({ m, v: v(r, m) }));
    const liniePoprz = u.g.append("g").selectAll("path").data(poprzednie).join("path").attr("d", r => linia(punkty(r)))
      .attr("fill", "none").attr("stroke", "var(--szary)").attr("stroke-width", 4).attr("stroke-linejoin", "round").attr("stroke-linecap", "round");
    const pb = punkty(biezacy).filter(d => d.v !== undefined), ost = pb.at(-1);
    const gBiez = u.g.append("g");   // biała „obwódka” oddziela czerwoną linię od szarych
    gBiez.append("path").attr("d", linia(pb)).attr("fill", "none").attr("stroke", "#fff").attr("stroke-width", 14).attr("stroke-linejoin", "round");
    gBiez.append("path").attr("d", linia(pb)).attr("fill", "none").attr("stroke", "var(--czerwony)").attr("stroke-width", 8)
      .attr("stroke-linejoin", "round").attr("stroke-linecap", "round");

    // podpisy linii i adnotacje – po animacji pojawiają się w tej kolejności
    const gPodpisy = u.g.append("g"), gDodatki = u.g.append("g");
    gPodpisy.append("circle").attr("cx", u.x(ost.m)).attr("cy", y(ost.v)).attr("r", 11).attr("fill", "var(--czerwony)").attr("stroke", "#fff").attr("stroke-width", 4);
    tekstSVG(gPodpisy, u.x(ost.m) + 20, y(ost.v), [[[biezacy, 700]]], { rozmiar: 30, kolor: "var(--czerwony)", obwodka: true });
    podpisy?.(gPodpisy, dane);
    dodatki?.(gDodatki, dane);

    // dymek: wartości wszystkich lat w danym miesiącu (od najnowszego)
    const ukryj = dymek(u,
      mm => `<b>${MIES_PELNE[mm - 1]}</b>` + lata.slice().reverse().filter(r => v(r, mm) !== undefined).map(r => r === biezacy
        ? `<div><span class="znak" style="background:var(--czerwony)"></span><strong>${r}: ${fmt(v(r, mm))}</strong></div>`
        : `<div>${r}: ${fmt(v(r, mm))}</div>`).join(""),
      mm => lata.filter(r => v(r, mm) !== undefined).map(r => ({ y: y(v(r, mm)), r: r === biezacy ? 10 : 7, kolor: r === biezacy ? "var(--czerwony)" : "var(--szary)" })));

    // animacja: lata rysują się po kolei, duży rok w rogu w kolorze rysowanej linii (pojawia się razem z linią)
    const licznik = u.g.append("text").attr("x", u.w).attr("dy", "0.8em").attr("text-anchor", "end").attr("font-size", 84)
      .attr("font-weight", 700).attr("opacity", 0).attr("aria-hidden", "true");
    const ukryjLinie = sel => sel.each(function () {
      const L = this.getTotalLength();   // przerwa dłuższa od linii – bez kropki zaokrąglonego końca
      d3.select(this).interrupt().attr("stroke-dasharray", `${L} ${L + 2}`).attr("stroke-dashoffset", L);
    });
    const rysuj = (sel, start, rok, kolor) => sel.transition().delay(start).duration(RYS).ease(d3.easeCubicInOut)
      .attrTween("stroke-dashoffset", function () {
        const L = this.getTotalLength();
        return t => {
          if (t > 0.01 && licznik.text() !== String(rok)) licznik.text(rok).attr("fill", kolor).attr("opacity", 1);
          return L * (1 - t);
        };
      })
      .on("end", function () { d3.select(this).attr("stroke-dasharray", null); });
    const animuj = (start0 = 400) => {
      u.animacjaTrwa = true; ukryj();
      licznik.interrupt().text("").attr("opacity", 0);
      [gPodpisy, gDodatki].forEach(gr => gr.interrupt().attr("opacity", 0));
      ukryjLinie(liniePoprz.interrupt().attr("stroke", "var(--tekst-2)"));
      ukryjLinie(gBiez.selectAll("path"));
      poprzednie.forEach((r, i) => {
        const start = start0 + i * (RYS + PRZERWA), sel = liniePoprz.filter(d => d === r);
        rysuj(sel, start, r, "var(--tekst-2)");                                                   // rysowany rok ciemniejszy…
        sel.transition().delay(start + RYS + PRZERWA).duration(400).attr("stroke", "var(--szary)"); // …potem szarzeje
      });
      const startBiez = start0 + poprzednie.length * (RYS + PRZERWA) + 200, koniec = startBiez + RYS;
      rysuj(gBiez.selectAll("path"), startBiez, biezacy, "var(--czerwony)");
      licznik.transition().delay(koniec + 600).duration(500).attr("opacity", 0);
      gPodpisy.transition().delay(koniec).duration(400).attr("opacity", 1);
      gDodatki.transition().delay(koniec + 700).duration(600).attr("opacity", 1).on("end", () => { u.animacjaTrwa = false; });
    };
    document.getElementById(`odtworz${nr}`).addEventListener("click", () => animuj());
    if (document.getElementById(`grafika${nr}`).classList.contains("nagrywana")) {
      u.svg.style("pointer-events", "none");
      animuj(1500);   // wykres od razu pusty, linie ruszają po 1,5 s (czas na włączenie nagrywania)
      addEventListener("click", () => animuj());
      addEventListener("keydown", e => { if (e.code === "Space") { e.preventDefault(); animuj(); } });
    }

    // opis alternatywny i tabela
    document.getElementById(`opis${nr}`).textContent = opis(dane);
    const niepelny = ostatniM < 12;
    tabela(nr, `${jednostka} według miesięcy; „–” oznacza brak danych.`, ["Miesiąc", ...lata],
      [...MIESIACE.map(m => [MIES_PELNE[m - 1], ...lata.map(r => v(r, m) === undefined ? "–" : fmt(v(r, m)))]),
       ["Razem", ...lata.map(r => fmt(sumaRoku(r)) + (r === biezacy && niepelny ? "*" : ""))]],
      niepelny ? `* ${biezacy}: suma tylko za miesiące I–${MIES_RZYMSKIE[ostatniM - 1]}.` : null);
  }).catch(bladDanych(nr));
}

// =====================================================================================
// WYKRES 1: pasażerowie lotniska Poznań-Ławica
// =====================================================================================
wykresLat({
  nr: 1, plik: "dane/lotnisko.csv", kolumna: "pasazerowie", jednostka: "Liczba pasażerów lotniska Poznań-Ławica",
  lewyMargines: 130,
  maxY: max => Math.ceil(max / 100000) * 100000,
  formatY: d => d ? `${fmt(d / 1000)}${NB}tys.` : "0",
  teksty: ({ pelne, sumaRoku }) => {
    const p = pelne[0], o = pelne.at(-1);
    document.getElementById("podtytul1").textContent = `Liczba pasażerów lotniska Poznań-Ławica w${NB}kolejnych miesiącach. ` +
      `W${NB}${o} r. było ich o${NB}${Math.round(100 * (sumaRoku(o) / sumaRoku(p) - 1))}% więcej niż w${NB}${p} r.`;
  },
  podpisy: (gr, { pelne, v, u, y }) => {
    // podpis najniższej linii (pierwszy pełny rok) pod jej szczytem – widać skok między pierwszym a ostatnim rokiem
    const r = pelne[0], mm = d3.greatest(MIESIACE, m => v(r, m));
    tekstSVG(gr, u.x(mm), y(v(r, mm)) + 34, [[[r, 700]]], { rozmiar: 30, kotwica: "middle", kolor: "var(--tekst-2)", obwodka: true });
  },
  opis: ({ lata, biezacy, pelne, sumaRoku, ostatniM, rekordy }) => {
    const rek = d3.greatest(rekordy, d => d.wartosc), doM = MIESIACE.filter(m => m <= ostatniM);
    return `Wykres liniowy pokazuje liczbę pasażerów lotniska Poznań-Ławica w każdym miesiącu w latach ${lata[0]}–${biezacy}. ` +
      `Każda linia to jeden rok; rok ${biezacy} (dane do ${MIES_DOPELNIACZ[ostatniM - 1]}) jest wyróżniony na czerwono. ` +
      `Każdy kolejny rok jest wyżej od poprzedniego: ${pelne.map(r => `${r} r. – ${fmtMln(sumaRoku(r))} mln`).join(", ")}. ` +
      `Najwięcej pasażerów jest latem, najmniej w styczniu i lutym. Rekordowy miesiąc to ${MIES_PELNE[rek.miesiac - 1]} ${rek.rok} r. (${fmt(rek.wartosc)}). ` +
      `Od stycznia do ${MIES_DOPELNIACZ[ostatniM - 1]} ${biezacy} r. obsłużono ${fmtMln(sumaRoku(biezacy, doM))} mln pasażerów ` +
      `wobec ${fmtMln(sumaRoku(biezacy - 1, doM))} mln rok wcześniej. Dane liczbowe w tabeli poniżej.`;
  },
});

// =====================================================================================
// WYKRES 2: śluby cywilne i konkordatowe – średnia liczba w miesiącu (pola skumulowane)
// =====================================================================================
wczytaj("dane/sluby.csv").then(wiersze => {
  // średnia z pełnych lat (z kompletem 12 miesięcy) – nowy pełny rok dołączy się sam
  const lata = [...new Set(wiersze.map(w => +w.rok))].filter(r => wiersze.filter(w => +w.rok === r).length === 12);
  const zLat = wiersze.filter(w => lata.includes(+w.rok));
  const sr = Object.fromEntries(["cywilne", "konkordatowe"].map(k =>
    [k, MIESIACE.map(m => d3.mean(zLat.filter(w => +w.miesiac === m), w => liczba(w[k])))]));
  const razem = MIESIACE.map((m, i) => sr.cywilne[i] + sr.konkordatowe[i]);   // górna krawędź = wszystkie śluby
  const okres = (k, mies) => d3.mean(mies, m => sr[k][m - 1]);
  const krot = k => okres(k, SEZON) / okres(k, ZIMA);
  const udzialSezonu = k => Math.round(100 * d3.sum(SEZON, m => sr[k][m - 1]) / d3.sum(sr[k]));
  const razy = v => (v - Math.floor(v) >= 0.15 ? "ponad " : "") + Math.floor(v) + "×";   // 2,1 → „2×”; od ,15 dopisuje „ponad”
  const zakres = `${lata[0]}–${lata.at(-1)}`;
  const [cLato, cZima, kLato, kZima] = [["cywilne", SEZON], ["cywilne", ZIMA], ["konkordatowe", SEZON], ["konkordatowe", ZIMA]]
    .map(([k, mies]) => Math.round(okres(k, mies)));
  // polska odmiana po liczbie: 1 ślub, 2–4 śluby (ale 12–14 ślubów), 5+ ślubów
  const odmiana = (n, [jeden, kilka, wiele]) =>
    n === 1 ? jeden : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? kilka : wiele;
  const sluby = n => odmiana(n, ["ślub", "śluby", "ślubów"]);
  const cyw = n => odmiana(n, ["cywilny", "cywilne", "cywilnych"]);
  const kon = n => odmiana(n, ["konkordatowy", "konkordatowe", "konkordatowych"]);

  document.getElementById("tytul2").innerHTML = `Latem ślubów <span class="cywilne">cywilnych</span><br>jest ${razy(krot("cywilne"))} więcej niż zimą,<br>` +
    `a${NB}<span class="konkordatowe">kościelnych</span> aż ${razy(krot("konkordatowe"))} więcej`;
  document.getElementById("okres2").textContent = `Średnie wyniki z${NB}lat ${zakres}`;
  document.getElementById("metoda2").textContent =   // wyjaśnienie „2×” i „10×” z tytułu
    `Latem (cze–wrz) średnio w${NB}miesiącu: ${cLato}${NB}${sluby(cLato)} ${cyw(cLato)} i${NB}${kLato}${NB}${kon(kLato)}. ` +
    `Zimą (gru–mar): ${cZima}${NB}${cyw(cZima)} i${NB}${kZima}${NB}${kon(kZima)}.`;

  const u = uklad(2);
  const y = d3.scaleLinear().domain([0, Math.ceil(d3.max(razem) / 50) * 50]).range([u.h, 0]);
  osY(u, y, y.ticks(5), fmt);
  const pole = (dol, gora) => d3.area().curve(d3.curveMonotoneX).x((d, i) => u.x(i + 1)).y0((d, i) => y(dol[i])).y1(d => y(d))(gora);
  u.g.append("path").attr("d", pole(MIESIACE.map(() => 0), sr.cywilne)).attr("fill", "var(--cywilne)");
  u.g.append("path").attr("d", pole(sr.cywilne, razem)).attr("fill", "var(--konkordatowe)");

  // dodatkowe obliczenie: na białym polu po lewej, linijki do prawej; nazwy i procenty w kolorach pól
  const KON = "var(--konkordatowe-tekst)", CYW = "var(--cywilne)";
  tekstSVG(u.g, u.x(5) + 10, y(y.domain()[1] * 0.97), [[["Od czerwca do września"]],
    [["odbywa się "], [`${udzialSezonu("konkordatowe")}%`, 700, KON], [" ślubów"]], [["konkordatowych", 700, KON]],
    [["i "], [`${udzialSezonu("cywilne")}%`, 700, CYW], [" "], ["cywilnych", 700, CYW]]], { rozmiar: 24, kotwica: "end", odGory: true });

  // dymek: średnie zaokrąglone do pełnych ślubów
  dymek(u, mm => `<b>${MIES_PELNE[mm - 1]} (średnio ${zakres})</b>` +
    `<div><span class="znak" style="background:var(--cywilne)"></span>cywilne: ${fmt(sr.cywilne[mm - 1])}</div>` +
    `<div><span class="znak" style="background:var(--konkordatowe)"></span>konkordatowe: ${fmt(sr.konkordatowe[mm - 1])}</div>` +
    `<div>razem: <strong>${fmt(razem[mm - 1])}</strong></div>`);

  const maxM = k => d3.greatest(MIESIACE, m => sr[k][m - 1]), minK = d3.least(MIESIACE, m => sr.konkordatowe[m - 1]);
  document.getElementById("opis2").textContent =
    `Wykres warstwowy pokazuje średnią miesięczną liczbę ślubów cywilnych (dolna warstwa) i konkordatowych (górna warstwa) ` +
    `zarejestrowanych w Urzędzie Stanu Cywilnego w Poznaniu w latach ${zakres}; górna krawędź to wszystkie śluby. ` +
    `Latem (czerwiec–wrzesień) odbywało się średnio ${cLato} ślubów cywilnych i ${kLato} konkordatowych miesięcznie, zimą (grudzień–marzec) ${cZima} i ${kZima}. ` +
    `Najwięcej ślubów cywilnych przypada na ${MIES_PELNE[maxM("cywilne") - 1]}, konkordatowych na ${MIES_PELNE[maxM("konkordatowe") - 1]}; ` +
    `najmniej konkordatowych jest w miesiącu: ${MIES_PELNE[minK - 1]}. Od czerwca do września odbywa się ${udzialSezonu("konkordatowe")}% ślubów ` +
    `konkordatowych i ${udzialSezonu("cywilne")}% cywilnych w roku. Dane liczbowe w tabeli poniżej.`;
  tabela(2, `Średnia miesięczna liczba ślubów zarejestrowanych w USC w Poznaniu, lata ${zakres}.`, ["Miesiąc", "Cywilne", "Konkordatowe", "Razem"],
    MIESIACE.map((m, i) => [MIES_PELNE[i], fmt(sr.cywilne[i]), fmt(sr.konkordatowe[i]), fmt(razem[i])]));
}).catch(bladDanych(2));

// =====================================================================================
// WYKRES 3: śluby poza lokalem USC
// =====================================================================================
wykresLat({
  nr: 3, plik: "dane/sluby.csv", kolumna: "poza_usc", jednostka: "Liczba ślubów poza lokalem USC w Poznaniu",
  maxY: max => Math.max(10, Math.ceil(max / 10) * 10), formatY: fmt, tloSezonu: true,
  podpisy: (gr, { pelne, v, u, y }) => {
    // rekordowy miesiąc wśród pełnych lat
    const rek = d3.greatest(pelne.flatMap(r => MIESIACE.map(m => ({ r, m, val: v(r, m) }))), d => d.val);
    gr.append("circle").attr("cx", u.x(rek.m)).attr("cy", y(rek.val)).attr("r", 7).attr("fill", "var(--szary)").attr("stroke", "#fff").attr("stroke-width", 3);
    tekstSVG(gr, u.x(rek.m) + 20, y(rek.val), [[[`${rek.r} – rekord`, 700]], [[`${fmt(rek.val)} ${slub(rek.val)} poza USC`]], [[MIES_MIEJSCOWNIK[rek.m - 1]]]],
      { rozmiar: 24, kolor: "var(--tekst-2)", obwodka: true }).select("tspan").attr("font-size", 30);
  },
  dodatki: (gr, { pelne, sumaRoku, u, y }) => {
    // udział sezonu w pełnych latach: tekst na białym polu po lewej, zaokrąglona strzałka do szarego pola
    const udzial = Math.round(100 * d3.sum(pelne, r => sumaRoku(r, SEZON)) / d3.sum(pelne, r => sumaRoku(r)));
    const t = tekstSVG(gr, 0, y(y.domain()[1] * 0.96), [[[`${udzial}%`, 700], [" takich ślubów"]], [[`z lat ${pelne[0]}–${pelne.at(-1)}`]],
      [[`odbyło się od${NB}czerwca`]], [[`do${NB}września`]]], { kotwica: "end", odGory: true });
    const prawa = (u.x(SEZON[0]) - u.krok / 2) / 2 + t.node().getBBox().width / 2;   // blok wyśrodkowany na białym polu, linijki do prawej
    t.selectAll(":scope > tspan").attr("x", prawa);
    const bb = t.node().getBBox();
    // strzałka = 90% połowy elipsy: z prawego boku tekstu łukiem w górę do szarego pola; grot rysowany ręcznie na osi linii
    const sx = prawa + 14, sy = bb.y + bb.height * 0.5, ry = 34, t0 = Math.PI * 0.9;
    const ex = u.x(SEZON[0]) + u.krok * 0.5, rx = (ex - sx) / (1 - Math.cos(t0));
    const cx = sx - rx * Math.cos(t0), cy = sy + ry * Math.sin(t0);
    const pkt = th => [cx + rx * Math.cos(th), cy - ry * Math.sin(th)];
    const [tx, ty] = pkt(0), dlGrotu = 14, polSzer = 7;
    const luk = d3.range(61).map(k => pkt(t0 * (1 - k / 60))).filter(([px, py]) => Math.hypot(px - tx, py - ty) >= dlGrotu - 1);
    gr.append("path").attr("d", d3.line().curve(d3.curveCatmullRom)(luk)).attr("fill", "none")
      .attr("stroke", "var(--tekst-2)").attr("stroke-width", 2.5).attr("stroke-linecap", "round");
    const [bx, by] = luk.at(-1), dl = Math.hypot(tx - bx, ty - by), ux = (tx - bx) / dl, uy = (ty - by) / dl;
    const px = tx - ux * dlGrotu, py = ty - uy * dlGrotu;
    gr.append("path").attr("d", `M${tx},${ty} L${px - uy * polSzer},${py + ux * polSzer} L${px + uy * polSzer},${py - ux * polSzer} Z`).attr("fill", "var(--tekst-2)");
  },
  opis: ({ lata, biezacy, pelne, v, sumaRoku, ostatniM }) => {
    const suma = d3.sum(pelne, r => sumaRoku(r)), sumaSezon = d3.sum(pelne, r => sumaRoku(r, SEZON));
    const poza = MIESIACE.filter(m => !SEZON.includes(m)), maxPoza = d3.max(lata, r => d3.max(poza, m => v(r, m)));
    const rekord = d3.greatest(pelne, r => sumaRoku(r));
    return `Wykres liniowy pokazuje liczbę ślubów zawartych poza lokalem Urzędu Stanu Cywilnego w Poznaniu w każdym miesiącu ` +
      `w latach ${lata[0]}–${biezacy}. Każda linia to jeden rok; rok ${biezacy} (dane do ${MIES_DOPELNIACZ[ostatniM - 1]}) jest wyróżniony na czerwono. ` +
      `W latach ${pelne[0]}–${pelne.at(-1)} ${Math.round(100 * sumaSezon / suma)}% takich ślubów (${fmt(sumaSezon)} z ${fmt(suma)}) ` +
      `odbyło się od czerwca do września. W pozostałych miesiącach było ich najwyżej ${fmt(maxPoza)} w miesiącu. ` +
      `Najwięcej takich ślubów w pełnym roku było w ${rekord} r. (${fmt(sumaRoku(rekord))}). ` +
      `W ${biezacy} r. do ${MIES_DOPELNIACZ[ostatniM - 1]} zawarto ich ${fmt(sumaRoku(biezacy))}. Dane liczbowe w tabeli poniżej.`;
  },
});

# Ritam · Rezultati testiranja

U simulaciji sporijeg uređaja s tri godine podataka Povijest se otvorila za **80 ms**, a potvrda serije prikazala se za **46 ms**. Lokalno spremanje završilo je za **211 ms** od dodira. Prvo otvaranje popunjenog dnevnika i dalje traje oko **0,85 s**.

## Uvjeti mjerenja

- Uspoređene su izgrađena verzija `786b88c` s početka testiranja i završna lokalna verzija. U međuvremenu se u projektu pojavila revizija `da25b39` s dijelom promjena za bržu Povijest i spremanje. Rezultati prikazuju zajednički učinak svih tih promjena.
- Chrome 159.0.8154.113 u Playwrightu na Windowsu, profil zaslona Pixel 7, hrvatski jezik, zona Europe/Zagreb. Procesor preglednika usporen je četiri puta za glavni test. Svaki je scenarij ponovljen pet puta u zasebnom privremenom profilu.
- Veliki dnevnik sadrži 1.095 dana, 626 završenih treninga, 15.024 radne serije, 3.285 obroka, 1.095 mjerenja i jedan trening u tijeku. Kraći dnevnik ima 90 dana, 52 treninga, 1.248 serija, 270 obroka i 90 mjerenja. Test stvara izmišljene podatke bez pristupa osobnom dnevniku.
- Vremena su u milisekundama. Prikaz je približno vrijeme od pokretanja radnje do okvira preglednika s promjenom. Spremanje se mjeri od početka iste radnje do kraja upisa u IndexedDB. Ta se vremena ne zbrajaju. Poslužitelj radi lokalno. Brzina mreže na Renderu, potrošnja baterije i ponašanje stvarnog telefona ostaju za terensku provjeru.

## Tri godine podataka uz četverostruko usporenje

| Radnja | Prije, medijan | Poslije, medijan | Poslije, najdulje |
|---|---:|---:|---:|
| Prvi prikaz praznog dnevnika | 717 | 699 | 749 |
| Otvaranje popunjenog dnevnika | 833 | 855 | 863 |
| Prikaz izmjene broja ponavljanja | 270 | 43 | 80 |
| Spremanje broja ponavljanja | 822 | 208 | 233 |
| Prikaz potvrde serije | 266 | 46 | 48 |
| Spremanje potvrđene serije | 842 | 211 | 275 |
| Otvaranje Napretka | 130 | 115 | 123 |
| Otvaranje Prehrane | 114 | 107 | 113 |
| Otvaranje Vježbi | 206 | 191 | 200 |
| Pretraga vježbi „squat” | 56 | 55 | 58 |
| Otvaranje Povijesti | 3072 | 80 | 108 |
| Pretraga najstarijeg obroka | 241 | 90 | 104 |
| Ponovno otvaranje nakon spremanja | 825 | 780 | 834 |

Prije se odmah stvaralo 2.816 redaka Povijesti. Sada se prvo prikazuje 40 redaka. Pretraga obuhvaća sve zapise, što test provjerava traženjem obroka iz prvoga dana. Graf koristi prethodno izračunate rezultate dok mijenjaš aktivnu seriju. Pri spremanju se ponovno provjeravaju izmijenjeni zapisi, uz provjeru jedinstvenosti na razini cijelog popisa. Već provjereni zapisi u memoriji zaštićeni su od naknadne izmjene na istom objektu.

## Dodatne usporedbe

Svaka ćelija prikazuje medijan prije i poslije dorada u milisekundama.

| Radnja | 90 dana, usporenje 4× | 1.095 dana, bez usporenja |
|---|---:|---:|
| Prvi prikaz praznog dnevnika | 621 → 696 | 210 → 187 |
| Otvaranje popunjenog dnevnika | 470 → 559 | 169 → 175 |
| Prikaz izmjene broja ponavljanja | 61 → 45 | 54 → 15 |
| Spremanje broja ponavljanja | 133 → 85 | 194 → 61 |
| Prikaz potvrde serije | 63 → 44 | 49 → 9 |
| Spremanje potvrđene serije | 137 → 76 | 165 → 46 |
| Otvaranje Napretka | 83 → 96 | 24 → 22 |
| Otvaranje Prehrane | 103 → 107 | 20 → 20 |
| Otvaranje Vježbi | 166 → 187 | 37 → 36 |
| Pretraga vježbi „squat” | 48 → 54 | 10 → 10 |
| Otvaranje Povijesti | 247 → 71 | 518 → 15 |
| Pretraga najstarijeg obroka | 38 → 22 | 44 → 17 |
| Ponovno otvaranje nakon spremanja | 425 → 495 | 157 → 168 |

Kod kraćeg dnevnika prvo otvaranje s podacima poraslo je s 470 na 559 ms, a ponovni ulazak s 425 na 495 ms. Rezultati ovise o opterećenju računala. Prilikom iduće optimizacije prioritet imaju pokretanje i čitanje dnevnika. Pohrana i dalje čita i zapisuje cijeli profil u jednoj transakciji. To održava kompatibilnost s postojećim dnevnicima i ograničava brzinu dugih dnevnika.

## Funkcionalne provjere

- Prošlo je 77 automatskih testova u devet testnih datoteka. Produkcijska izgradnja i provjera tipova su uspješne.
- U Chromeu su provjereni unos, izmjena i ponavljanje treninga, prethodni rezultati po seriji, zagrijavanje, pauza, promjena plana, dnevni koraci, mjerenja, grafovi, obroci, povijest, 200 vježbi, anatomska karta, favoriti, uvoz i povrat kopije. Za signale i zadržavanje uključenog zaslona test koristi simulirane mogućnosti uređaja.
- U Chromeu i WebKitu provjereni su mali zasloni, nadogradnja aplikacije, obnova lokalnih datoteka, zagrijavanje, nastavak serije, spremanje obroka i koraka bez mreže. Vanjska usluga wger nije korištena za probne unose.

## Kako ponoviti

Pokreni u mapi `ritam` nakon instalacije ovisnosti. Potreban je lokalni Chrome. Za usporedbu s drugom izgrađenom verzijom postavi `QA_PERF_ROOT` na mapu te verzije koja sadržava `serve.mjs` i `dist`.

```powershell
npm test
npm run build
$env:QA_CPU = "4"
$env:QA_RUNS = "5"
$env:QA_DAYS = "1095"
npm run qa:perf
$env:QA_DAYS = "90"
npm run qa:perf
```

[Upute za korištenje i ostale provjere](README.md)

## Prijedlozi za iduću verziju

1. **Usporedba treninga po seriji** u sažetku bi pokazala je li napredak došao iz veće kilaže ili dodatnog ponavljanja pri istoj kilaži.
2. **Podsjetnik na kopiju** nakon određenog broja treninga mogao bi prikazati datum zadnjeg izvoza i gumb za novu kopiju. Podaci zasad ostaju samo na uređaju.
3. **Osobni cilj koraka** mogao bi se prikazati kao crta na grafu uz broj dana kada je cilj dosegnut. Dani bez zapisa ostali bi prazni.

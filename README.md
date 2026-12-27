# Ritam

Osobni dnevnik treninga i prehrane na hrvatskom. Na Androidu i iPhoneu možeš ga dodati na početni zaslon i koristiti u teretani bez interneta. Sadrži plan treninga, bilježenje serija, grafove napretka, unos kalorija po obroku i 200 lokalnih vježbi s anatomskom kartom.

**Dnevnik ostaje na uređaju.** Render poslužuje javno dostupnu aplikaciju. Svaki posjetitelj ima svoju lokalnu pohranu u pregledniku (IndexedDB). Nema prijave ni automatske sinkronizacije. Katalog radi bez interneta. Dodatna pretraga na wger.de šalje upisani pojam samo kad je sam pokreneš.

## 1. Prvi push na GitHub

Na [GitHubu](https://github.com/new) napravi prazan repozitorij. Preporuka je **Private**. Ostavi isključeno dodavanje datoteka README, licence i .gitignore. Kopiraj HTTPS adresu repozitorija.

U PowerShellu otvori **korijensku mapu projekta** u kojoj su `render.yaml` i mapa `ritam`. Ako već imaš pripremljenu lokalnu granu `main` bez udaljenog repozitorija, pokreni sljedeće naredbe.

```powershell
git status --short --branch
git remote add origin (Read-Host "Zalijepi HTTPS URL GitHub repozitorija")
git remote -v
git push -u origin main
```

Prije zadnje naredbe provjeri da `origin` pokazuje na tvoj repozitorij. Ako je već postavljen, preskoči `git remote add`. Lozinke i pristupne tokene čuvaj izvan URL-a i projekta. [GitHubove upute za postojeći projekt](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github).

## 2. Objava na Renderu

1. U [Render Dashboardu](https://dashboard.render.com/) odaberi **New → Blueprint** i poveži GitHub repozitorij. Za privatni repozitorij odobri Renderu pristup tom projektu.
2. Odaberi granu `main`. Ostavi putanju `render.yaml` u korijenu repozitorija. Unesi naziv Blueprinta po izboru.
3. Provjeri da pregled prikazuje jednu statičku stranicu `ritam-trening` i odaberi **Deploy Blueprint**. Nisu potrebni baza podataka, API ključ ni dodatni poslužitelj.
4. Nakon uspješne izgradnje otvori stranicu servisa i kopiraj njegovu javnu **HTTPS adresu** na mobitel. Koristi istu adresu pri svakom pokretanju.

[Konfiguracija](render.yaml) postavlja `ritam` kao radnu mapu. Render pokreće `npm ci --include=dev && npm test && npm run build` i objavljuje samo `./dist`. Uključena su pravila za predmemoriju i zaštitna HTTP zaglavlja. Oznaka `noindex` ne ograničava pristup stranici. [Renderove upute za Blueprint](https://render.com/docs/infrastructure-as-code).

## 3. Instalacija na mobitel

Otvori dobivenu HTTPS adresu u pregledniku na mobitelu. Lokalna adresa `127.0.0.1:4173` vodi na uređaj na kojem je otvoriš.

- **Android** — u Chromeu otvori **Postavke** u Ritmu i dodirni **Instaliraj Ritam** ako je gumb dostupan. U izborniku Chromea možeš odabrati **⋮ → Instaliraj i izradi prečac → Instaliraj**. Na nekim verzijama opcija se zove **Dodaj na početni zaslon**. [Upute za Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=hr).
- **iPhone** — u Safariju odaberi **Dijeli → Dodaj na početni zaslon**, uključi otvaranje kao web-aplikacije ako postoji ta opcija i odaberi **Dodaj**. [Upute za Safari](https://support.apple.com/hr-hr/guide/iphone/iph42ab2f3a7/ios).

Pokreni Ritam **s nove ikone dok imaš internet**. U **Postavke → Ritam na uređaju** pričekaj **Spremno za rad bez mreže**. Ako nedostaju datoteke, dodirni kružnu strelicu dok si na mreži. Ako je ponuđeno, možeš zatražiti trajnu pohranu.

## 4. Prije prvog treninga

- **Probaj bez signala.** U profilu **Primjer** potvrdi seriju, pričekaj spremanje i zaključaj zaslon. Uključi zrakoplovni način rada, zatvori Ritam i ponovno ga otvori s ikone. Provjeri možeš li nastaviti trening, pretražiti vježbe i dodati obrok. Vrati se u **Moj dnevnik** prije stvarnog unosa.
- **Prenesi postojeće podatke.** Na računalu u izvornom dnevniku odaberi **Postavke → Izvezi kopiju**. Prenesi JSON privatnim putem na mobitel. U aplikaciji otvorenoj s ikone provjeri da si u osobnom dnevniku i odaberi **Postavke → Vrati kopiju**. Pregledaj podatke prije potvrde.
- **Povrat zamjenjuje cijeli dnevnik na odredištu.** Ako na mobitelu već imaš zapise, prvo izvezi i tu kopiju. JSON nije šifriran. Čuvaj ga izvan projekta i redovito radi nove kopije. Promjena uređaja, profila preglednika ili adrese otvara zasebnu pohranu. Brisanjem podataka web-stranice možeš izgubiti dnevnik.

## Ažuriranja i razvoj

Nakon objave novog izdanja poveži mobitel s internetom i u **Postavkama** dodirni kružnu strelicu. Pričekaj spremanje treninga i odaberi **Primijeni ažuriranje** kad se pojavi. Možeš i zatvoriti sve prozore stare verzije pa ponovno pokrenuti aplikaciju.

Za lokalni rad koristi Node.js 26.4 ili noviji iz serije 26 i npm 11. Iz mape `ritam` pokreni `npm ci`, `npm test`, `npm run build` i `npm run preview`. Instalacija i predmemorija rade u izgrađenoj verziji. [Detaljne upute za trening, prehranu, sigurnosne kopije i testiranje](ritam/README.md).

Git uključuje samo odabrane projektne datoteke. Prilikom dodavanja novih vrsta datoteka provjeri oba pravila `.gitignore` i sadržaj s `git diff --cached --stat`. U repozitorij ne dodaj osobne dokumente, izvezene dnevnike ni sadržaj mape `dist`.

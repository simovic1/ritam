# Ritam

Privatni dnevnik treninga na hrvatskom. Dnevnik, favoriti i vlastite vježbe spremaju se na uređaj u IndexedDB odabranog preglednika. Nema prijave, telemetrije ni sinkronizacije. Katalog od 200 vježbi i anatomska karta dio su aplikacije. Dodatnu internetsku pretragu pokrećeš zasebno.

## Pokretanje na ovom računalu

Dvoklik na **Pokreni Ritam.cmd** otvara [moj dnevnik](http://127.0.0.1:4173/) na Windowsu. Za rad s već izgrađenom aplikacijom potrebni su Node.js, mapa `dist` i datoteka `serve.mjs`. Ako je lokalni poslužitelj već aktivan, dovoljno je otvoriti poveznicu.

- Koristi isti preglednik, njegov isti profil i istu adresu. Drugi port ili naziv računala ima zasebnu pohranu. Izbjegavaj privatni način rada. Prije brisanja podataka preglednika izvezi kopiju.
- Poslužitelj sluša samo na ovom računalu. Za mobitel koristi objavljenu HTTPS adresu. Konfiguracija za Render i koraci za objavu nalaze se u [glavnim uputama repozitorija](../README.md).

## Pokretanje na mobitelu

1. Na Androidu otvori objavljenu adresu u Chromeu i odaberi **Postavke → Instaliraj Ritam** ako je gumb dostupan. Instalaciju možeš pokrenuti i preko izbornika preglednika. Na iPhoneu u Safariju odaberi **Dijeli → Dodaj na početni zaslon** i uključi otvaranje kao web-aplikacije.
2. Dok imaš internet, otvori Ritam s ikone. U **Postavke → Ritam na uređaju** pričekaj poruku **Spremno za rad bez mreže**. Kružnom strelicom možeš pokrenuti obnovu datoteka i provjeriti ima li ažuriranja. Odaberi **Primijeni ažuriranje** kad završiš s unosom ili zatvori sve prozore stare verzije i ponovno otvori aplikaciju.
3. Ako želiš prenijeti dnevnik, na računalu odaberi **Postavke → Izvezi kopiju**, a na mobitelu u osobnom profilu **Postavke → Vrati kopiju**. Povrat zamjenjuje cijeli dnevnik odabranog profila. Redovito radi zasebne kopije čak i ako ti preglednik odobri trajnu pohranu.

## Biblioteka vježbi

Otvori [Vježbe](http://127.0.0.1:4173/#vjezbe) ili [primjer s izmišljenim rezultatima](http://127.0.0.1:4173/?primjer#vjezbe). Istu biblioteku otvara **Dodaj vježbu** u planu, prije početka i tijekom treninga.

- Pretražuj nazive na hrvatskom i engleskom, s dijakritičkim znakovima ili bez njih. Pokušaj s „čučanj”, „cucanj”, „squat” ili „RDL”. Popis možeš suziti prema opremi i vrsti pokreta.
- Dodirni mišić sprijeda ili straga ili izaberi jednu od 16 skupina iz popisa. Na tipkovnici koristi Tab za prelazak između figura, strelice za odabir područja i Enter za potvrdu. **Uključi pomoćne skupine** dodaje vježbe u kojima odabrani mišić pomaže. Ponovnim dodirom mišića uklanjaš taj filtar.
- Zvjezdica dodaje vježbu u **Favorite**. **Nedavno** prikazuje vježbe s potvrđenim radnim serijama iz završenih treninga. Vlastitu varijantu spremi preko **Nova vježba** i pronađi je pod **Moje**.
- U biblioteci odaberi **+** za početak treninga, dodavanje u trening u tijeku ili u postojeći plan. U planu upotrijebi **Zamijeni vježbu ili opremu** za drugu varijantu i pregledaj predložene serije i težinu.
- Odaberi naziv vježbe za detalje. Nakon prve završene radne serije u završenom treningu pojavit će se zadnji rezultat, a nakon drugog usporedivog treninga i mali graf. **Napredak** otvara cijelu povijest te vježbe. Za serije bez dodatnog opterećenja prati se najveći broj ponavljanja u jednoj radnoj seriji. Serije s dodatnim utezima uspoređuju se odvojeno.

Pretraga kataloga radi lokalno. Ako želiš proširiti katalog, otvori **Pretraži wger** i upiši pojam u zaseban obrazac. Tek kad pritisneš **Traži**, preglednik šalje pojam na wger.de. Podaci iz dnevnika ostaju na uređaju. Prije spremanja provjeri naziv, opremu i mišićne skupine. Uvezena vježba zadržava podatke o izvoru i licenci te je ubuduće dostupna bez mreže.

## Prvi trening

1. Na zaslonu **Danas** odaberi **Započni trening**, zatim **Dodaj vježbu**. Za probu postoji zasebni [Primjer](http://127.0.0.1:4173/?primjer) s izmišljenom poviješću. Otvaraš ga dodavanjem `?primjer` na kraj adrese. Gumb **Moj dnevnik** vraća te u osobni profil.
2. Odaberi vježbu i dodirni je za postavljanje broja serija, težine, ponavljanja i odmora. Odaberi **Kreni**. Za redoviti raspored koristi **Plan → Novo razdoblje → Dodaj trening**.
3. Potvrdi seriju jednim dodirom. RPE označava doživljeni napor te serije i ostaje prazan dok ga ne upišeš. Naziv treninga otvara popis vježbi i mogućnosti preslagivanja, zamjene ili otkazivanja. Odmor se računa prema vremenu završetka.
4. Odaberi **Završi trening**, provjeri trajanje i potvrdi. U **Napretku** dodirni točku na grafu i otvori opis ispod nje ili odaberi datum u tablici. Tipke sa strelicama mijenjaju odabranu točku, a Enter otvara zapis.
5. Kad sve planirane serije dosegnu gornju granicu ponavljanja, prozor za početak nudi **Prijedlog kilaže** s korakom više za svaku seriju. Kod treninga koji još nisi radio može ponuditi i zadnju kilažu iste vježbe iz drugog treninga. Primjenjuje se samo na dodir i ne mijenja plan.
6. Za trening koji si zaboravio upisati odaberi prošli datum i **Dodaj prošli trening**. Ispravi predložene serije i odaberi **Spremi trening**. Štoperica se pritom ne pokreće.
7. U **Postavke → Oprema i odmor** možeš isključiti zvuk i vibraciju za kraj odmora ili zadržati zaslon upaljenim tijekom treninga. Signal radi dok je Ritam otvoren na zaslonu.
8. U **Povijesti** pronađi vježbu po imenu ili odaberi mjesec. **Ponovi trening danas** priprema novi prijedlog prema stvarno odrađenim serijama. RPE, potvrde i datumi starog treninga ostaju u povijesti.

Svaka vježba u biblioteci ima trajni identifikator. Preimenovanje preko **Vježbe → Uredi** čuva graf, a postojeći zapisi zadržavaju izvorni naziv. Stariji zapisi povezuju se prema prepoznatom nazivu i istoj opremi. Za dvije različite sprave iste vrste koristi različite nazive. Za bučice se kilogrami i volumen bilježe po ruci. Procjena 1RM uzima najbolju radnu seriju od 2 do 10 ponavljanja po Epleyju. Za jedno ponavljanje prikazana je stvarna kilaža. Pripremne serije ne ulaze u volumen.

## Prijedlozi serija i zagrijavanje

Kad ponovno pokreneš istu vježbu s istom opremom, Ritam predlaže kilograme i ponavljanja iz odgovarajuće radne serije posljednjeg završenog treninga. Ako si prošli put odradio 80 × 8, 75 × 7 i 70 × 6, svaka serija dobiva svoj prijedlog. Potvrda prve s drugom kilažom čuva prijedlog za drugu. Preskočena serija ostaje na svom rednom mjestu. RPE upisuješ svaki put iznova.

Prije početka vidiš što će se prenijeti. Prijenos ostaje i nakon kopiranja razdoblja ako trening zadrži naziv. Ako promijeniš samo raspon ponavljanja, ostaje zadnja kilaža. Ručno odabrana kilaža prije treninga, prihvaćeni prijedlog povećanja i nova kilaža u planu imaju prednost. Kad nema odgovarajućeg rezultata, ostaje plan ili prijedlog iz prethodne serije u ovom treningu. Ranije spremljeni treninzi u tijeku zadržavaju svoje podatke.

U detaljima vježbe u planu upiši broj serija u **Zagrijavanje**. Tijekom treninga koristi **Dodaj zagrijavanje** prije prve potvrđene radne serije te vježbe. Prenose se kilogrami i ponavljanja zadnjeg zagrijavanja iste vježbe ako su ispod radne kilaže. Bez takvog zapisa početna vrijednost za šipku odgovara njezinoj masi iz Postavki. Odmor nakon zagrijavanja traje najviše 60 sekundi. Kilograme i ponavljanja možeš promijeniti. U izborniku **Serije** možeš ukloniti nepotvrđeno zagrijavanje. Zagrijavanja imaju zasebne redne brojeve i ne ulaze u radni volumen ili rekorde.

## Vježbe na metre ili vrijeme

U detaljima vježbe u planu ili prije početka treninga pod **Mjeri se** odaberi ponavljanja, metre ili vrijeme u sekundama. Kod vlastite vježbe isti izbor postoji u **Nova vježba** i vrijedi za svaki budući odabir. Uz metre i vrijeme možeš upisati i kilažu. Takve serije ne ulaze u volumen ni procjenu 1RM. Graf prikazuje najveću udaljenost ili najduže vrijeme. Rezultati iste vježbe u različitim jedinicama vode se odvojeno.

## Dnevni koraci

Na stranici **Danas** u kartici **Koraci** dodirni **Upiši korake** ili jedan od sedam dana na grafu. Možeš ih unijeti zajedno s drugim mjerenjima. Za 12 tisuća koraka prihvaćeni su zapisi 12000 i 12.000. Unos je ručan. Prazan dan ostaje izvan prosjeka, a upisana nula ulazi u izračun.

**Postavi cilj** određuje dnevni cilj koraka. Isprekidana crta na grafu prikazuje cilj, a ispod grafa piše u koliko je od prikazanih sedam dana ostvaren. Isti cilj vrijedi za sve dane, a možeš ga promijeniti i u **Postavke → Ciljevi**.

**Napredak** prikazuje zadnjih sedam dana do danas. Na stranici **Danas** odaberi stariji datum za pregled prethodnog razdoblja. U **Povijesti** traži „koraci” ili odaberi **Mjerenja**. Koraci su uključeni u JSON kopiju. Starije kopije možeš otvoriti u novoj verziji. Prije uvoza nove kopije na drugi uređaj prvo ažuriraj Ritam na njemu.

## Prehrana

Otvori [Prehranu](http://127.0.0.1:4173/#prehrana) ili [ogledni dnevnik](http://127.0.0.1:4173/?primjer#prehrana). Na zaslonu **Danas** postoji i prečac **Dodaj obrok** za odabrani datum. U mobilnom prikazu **Prehrana** je na donjoj traci, a **Postavke** su gore desno uz ikonu za promjenu teme.

1. Odaberi vrstu obroka, upiši kalorije i odaberi **Spremi obrok**. Naziv i proteini u gramima su izborni. Proteini mogu imati jednu decimalu. Možeš upisati više obroka iste vrste.
2. Za ponavljanje odaberi **Dodaj obrok → Ponovi obrok**, odaberi jedan od šest nedavnih unosa i po potrebi izmijeni količine prije spremanja. Dodir spremljenog retka otvara uređivanje i uklanjanje. Nakon brisanja možeš odmah odabrati **Poništi**.
3. Boje prstena odgovaraju vrstama obroka. Bez cilja prikazuju se udjeli u dnevnom zbroju. Preko **Postavi cilj** možeš zadati vlastiti dnevni cilj kalorija ili proteina. Ako uz dio obroka nedostaju proteini, oznaka ≥ prikazuje koliko je grama zabilježeno.
4. Kad je dnevni unos kalorija potpun, označi **Svi obroci su uneseni**. Promjena, dodavanje ili uklanjanje obroka ponovno otvara taj dan. U prosjek ulaze samo označeni dani. Prazan dan ostaje bez podatka.
5. Za pregled drugog dana dodirni stupac grafa ili odaberi datum. U **Povijest → Obroci** možeš potražiti i određeno jelo.

## Kratka provjera prije prve uporabe

Za probu koristi profil **Primjer** s izmišljenim podacima. Provjeri možeš li jednom rukom dodati seriju, nakratko prijeći na obroke, vratiti se u trening i nastaviti s idućom serijom. Zatim provjeri ponašanje nakon zaključavanja zaslona i ponovnog otvaranja bez mreže. Za svaki problem zabilježi na kojem se uređaju dogodio, koji je bio zadnji dodir i što si očekivao vidjeti. Za probu povrata kopije koristi zaseban probni profil preglednika.

## Sigurnosne kopije

U **Postavkama** redovito izvezi JSON kopiju i čuvaj je na privatnom mjestu izvan projekta. Kopija nije šifrirana. U njoj su i mjerenja, obroci, ciljevi, nedovršeni trening, favoriti te tvoje dopune biblioteke. Zaseban izvoz plana prenosi razdoblja, predloške i korištene definicije vježbi. Prije povrata pregledaj promjene i po potrebi spremi postojeću kopiju. Povrat starije kopije bez obroka uklanja trenutačne unose prehrane.

**Uvezi stari dnevnik** prepoznaje zasebne dnevne JSON zapise ili njihov niz. Prikazuje pregled prije potvrde. Podržava datum, naziv treninga, trajanje, bilješke, dnevne mjere te odvojene radne i pripremne serije s oznakom kg i ponavljanjima. Nepoznate strukture treba provjeriti u pregledu uvoza. Nema automatskog učitavanja datoteka iz okolnih mapa.

## Razvoj i provjera

[Rezultati testiranja performansi i prijedlozi dorada](PERFORMANSE.md)

Korišten je Node.js 26.4 i npm 11. Naredbe za razvoj pokreću se iz mape `ritam`.

```powershell
npm ci
npm run dev
npm test
npm run build
npm run qa
npm run qa:library
npm run qa:nutrition
npm run qa:mobile
npm run qa:training
npm run qa:perf
npm run preview
```

Razvojna verzija nema servisni radnik. `npm run build` generira aplikaciju, ikone i verzioniranu predmemoriju u `dist`. `npm run preview` pokreće istu lokalnu verziju kao Windows pokretač. `npm run qa` koristi instalirani Chrome, privremene profile, izmišljene podatke i zaseban lokalni poslužitelj na portu 4189. Snimke sprema u `qa/shots`. `npm run qa:library` na portu 4192 provjerava kartu, pretragu, favorite, promjenu naziva, plan, grafove i ponovno otvaranje bez mreže.

`npm run qa:nutrition` na portu 4194 provjerava unos obroka, dnevne zbrojeve, prosjek, ciljeve, uređivanje i poništavanje brisanja, povijest, izvoz i povrat kopije te povratak u trening bez mreže.

`npm run qa:training` na portu 4198 provjerava naknadni unos, prijedloge po seriji, zagrijavanje, korake, signal odmora i zaboravljeni trening. `npm run qa:perf` na portu 4196 mjeri brzinu s tri godine izmišljenih podataka. Varijable `QA_DAYS`, `QA_RUNS` i `QA_CPU` određuju broj dana, broj ponavljanja i faktor usporavanja procesora u Chromeu.

`npm run qa:mobile` pokreće zaseban poslužitelj na slobodnom lokalnom portu i privremeni Chrome profil. Provjerava instalacijske uvjete, ikone, ekrane širine 320 do 430 piksela, obnovu predmemorije, promjenu verzije i nastavak rada nakon prekida mreže. Dodatnu simulaciju iPhonea u WebKitu možeš pokrenuti iz PowerShella nakon izgradnje.

```powershell
node node_modules/playwright-core/cli.js install webkit
$env:QA_BROWSER = "webkit"
npm run qa:mobile
Remove-Item Env:QA_BROWSER
```

U kasnijoj fazi ostaju opcionalni semafor i savjeti, prošireni tjedni pregled i više uređaja. Pripremljeni su trajni identifikatori, verzija sheme, vremena izmjena i evidencija brisanja.

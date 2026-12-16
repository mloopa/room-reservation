# Rezerwacja sal

Kalendarz rezerwacji sal Wydziału Technologii Kosmicznych AGH. Każdy może sprawdzić dostępność. Rezerwować i zmieniać rezerwacje mogą tylko osoby z listy uprawnionych. Logują się jednorazowym linkiem wysłanym na adres AGH.

## Zasady

- Lista uprawnionych jest w tabeli `booking_users`. Migracja `005` wpisuje sześć adresów: `tuhl`, `asw`, `topolska`, `molek`, `kdp`, `jilnicki` (wszystkie `@agh.edu.pl`). Listę zmienia administrator pod `/admin`.
- Kolory w kalendarzu: wolny termin ma zielone tło, zarezerwowany pomarańczowe. Wykrzyknik oznacza konflikt, czyli rezerwację, która ustąpiła rezerwacji priorytetowej.
- Autor zmienia lub odwołuje swoją rezerwację najpóźniej dzień przed terminem (do północy). Później może to zrobić tylko osoba z priorytetem albo administrator. Rezerwację, która ustąpiła priorytetowi, autor może przenieść zawsze.
- Rezerwacja stała to ten sam dzień i godzina co tydzień, domyślnie do końca semestru: zimowy do 31 stycznia, letni do 30 czerwca (`bookingConfig.semester`). Seria może mieć najwyżej 30 tygodni. Zajęte terminy można pominąć.
- Priorytet nadaje administrator osobom z listy, na przykład Władzom Wydziału. Rezerwacja priorytetowa zajmuje termin mimo innych rezerwacji. Tamte zostają w kalendarzu z wykrzyknikiem i nie zajmują terminu, a ich autor i `ADMIN_NOTIFY_EMAIL` dostają e-mail. Gdy rezerwacja priorytetowa zostanie odwołana albo przeniesiona, ustąpione rezerwacje wracają, jeśli termin jest wolny.
- Osoba z priorytetem i administrator mogą zmieniać każdą rezerwację. Administrator zalogowany pod `/admin` ma te uprawnienia także w kalendarzu.
- Każde utworzenie, zmiana, odwołanie, ustąpienie i przywrócenie rezerwacji trafia do historii zmian pod `/admin`.
- Przełącznik w nagłówku włącza ciemny motyw. Wybór zostaje w przeglądarce. Bez wyboru obowiązuje ustawienie systemu.

## Uruchomienie lokalne

```bash
npm install
npm run dev
```

Aplikacja działa na [http://127.0.0.1:3847](http://127.0.0.1:3847). Bez `DATABASE_URL` dane trzyma lokalna baza PGlite (katalog `.pglite/`). Migracje wykonują się przy starcie.

## Migracje i PostgreSQL

Pliki schematu są w `migrations/`. Przy publikacji i przy ustawionym `DATABASE_URL` uruchamia je `npm run build` oraz `npm run migrate`.

```bash
docker compose up -d
npm run migrate
npm run seed
```

Hasło PostgreSQL ustaw w powłoce jako `POSTGRES_PASSWORD` i dopisz je tylko do lokalnego `.env` (nie commituj tego pliku). Migracja `003_room_2_06.sql` zostawia jedną dostępną salę: Sala 2.06. Sale demonstracyjne zostają w bazie, ale są wyłączone.

## Poczta i adres linków

Skopiuj `.env.example` do `.env`.

- `APP_BASE_URL` — początek linku do logowania. Lokalnie może być `http://127.0.0.1:3847`. W środowisku docelowym podaj adres `https://…`.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` — serwer poczty. Opcjonalnie `SMTP_USER` i `SMTP_PASSWORD`. Dla skrzynki AGH: `poczta.agh.edu.pl`, port `465`, użytkownik `srslab@agh.edu.pl` i hasło do aplikacji z webmaila.
- `ADMIN_NOTIFY_EMAIL` — po zapisie rezerwacji ten adres dostaje salę, termin, e-mail i telefon. Domyślnie `srslab@agh.edu.pl`.
- `ADMIN_PASSWORD` — hasło do strony `/admin`. Bez niego lista z numerami telefonów jest zamknięta.

Do testów lokalnych użyj [Mailpit](https://github.com/axllent/mailpit). Z Dockerem: `docker compose up -d` (SMTP `127.0.0.1:1025`, skrzynka `http://127.0.0.1:8025`). Bez Dockera uruchom binarkę `mailpit` z tymi samymi portami.

Link do logowania jest jednorazowy i ważny 15 minut. Samo otwarcie linku nie loguje. Logowanie następuje po przycisku „Zaloguj”. Sesja trwa 30 dni.

## Sale i godziny

Godziny, krok 30 minut, strefa `Europe/Warsaw` i limity wysyłki są w `src/lib/booking-config.ts`.

Jedyna aktywna sala to Sala 2.06 (`id` `2-06`). Kolejną salę dodaj nową migracją `insert` do tabeli `rooms`. Nie usuwaj kolumn, których używa już opublikowana baza. Po zapisie rezerwacji informacja z telefonem idzie na `ADMIN_NOTIFY_EMAIL`. Kalendarz pokazuje imię, nazwisko i krótki opis. Telefonu i adresu e-mail nie pokazuje. Angielska wersja jest pod `/en`. Panel `/admin` otwiera hasło `ADMIN_PASSWORD`. Aplikacja nie wysyła SMS.

## Wdrożenie na Mikrusie 2.1

Aplikacja potrzebuje Node.js i PostgreSQL. Budowanie zrób na swoim komputerze. Na Mikrusie 2.1 (1 GB RAM) uruchamia się tylko gotowa paczka i mała baza. Skrypt ogranicza PostgreSQL do 64 MB `shared_buffers` i próbuje dodać 1 GB pliku wymiany. Na Mikrusie wymiana bywa zablokowana — wtedy instalacja idzie dalej bez niej.

Na komputerze:

```bash
git clone https://github.com/mloopa/room-reservation.git
cd room-reservation
npm ci
npm run pack:mikrus
```

Powstaje `rezerwacje-mikrus.tgz`. Polecenie SSH i port są w panelu Mikrusa (port to zwykle `10000` plus numer serwera). Wgraj paczkę tym samym hostem i portem:

```bash
scp -P PORT_SSH rezerwacje-mikrus.tgz root@HOST:/root/
ssh -p PORT_SSH root@HOST
```

Na serwerze:

```bash
mkdir -p /opt/rezerwacje
tar -xzf /root/rezerwacje-mikrus.tgz -C /opt/rezerwacje
bash /opt/rezerwacje/deploy/mikrus/setup.sh
nano /etc/rezerwacje.env
```

W `/etc/rezerwacje.env` ustaw trzy rzeczy: `APP_BASE_URL` (adres `https://…` bez ścieżki), `SMTP_PASSWORD` (hasło do aplikacji z webmaila AGH) i `ADMIN_PASSWORD`. Potem:

```bash
systemctl restart rezerwacje
```

Aplikacja słucha na porcie `3847` po IPv6. HTTPS dokłada Mikrus, nie instaluj certbota. Najpierw sprawdź, że proces odpowiada, i dopiero wtedy podepnij domenę. W terminalu serwera:

```bash
domena rezerwacje.bieda.it 3847
```

Możesz wybrać inną nazwę w domenach `bieda.it`, `byst.re` albo `toadres.pl`. Ten sam adres wpisz w `APP_BASE_URL` i zrestartuj usługę. Własną domenę podepnij przez Cloudflare albo mechanizm Mikrusa i też wpisz ją w `APP_BASE_URL`.

Sprawdzenie: zaloguj się adresem z listy, zarezerwuj termin i zobacz, czy list doszedł na `srslab@agh.edu.pl`. Lista uprawnionych, rezerwacje z telefonami i historia zmian są pod `/admin`.

Logi: `journalctl -u rezerwacje -n 50 --no-pager`. Kopia bazy: `runuser -u postgres -- pg_dump rezerwacje > rezerwacje.sql`.

## Testy

```bash
npm test
```

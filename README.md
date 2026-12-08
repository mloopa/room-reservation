# Rezerwacja sal

Kalendarz rezerwacji sal Wydziału Technologii Kosmicznych AGH. Każdy może sprawdzić dostępność. Rezerwacja wymaga adresu `@agh.edu.pl` i numeru telefonu, a termin zapisuje się dopiero po kliknięciu linku z wiadomości e-mail.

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

- `APP_BASE_URL` — początek linku potwierdzającego. Lokalnie może być `http://127.0.0.1:3847`. W środowisku docelowym podaj adres `https://…`.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` — serwer poczty. Opcjonalnie `SMTP_USER` i `SMTP_PASSWORD`.

Do testów lokalnych użyj [Mailpit](https://github.com/axllent/mailpit). Z Dockerem: `docker compose up -d` (SMTP `127.0.0.1:1025`, skrzynka `http://127.0.0.1:8025`). Bez Dockera uruchom binarkę `mailpit` z tymi samymi portami.

Link w wiadomości jest jednorazowy i ważny 15 minut. Otwarcie linku pokazuje podsumowanie; zapis następuje po przycisku „Potwierdź rezerwację”. Zgłoszenie oczekujące nie zajmuje terminu w kalendarzu.

## Sale i godziny

Godziny, krok 30 minut, strefa `Europe/Warsaw` i limity wysyłki są w `src/lib/booking-config.ts`.

Jedyna aktywna sala to Sala 2.06 (`id` `2-06`). Kolejną salę dodaj nową migracją `insert` do tabeli `rooms`. Nie usuwaj kolumn, których używa już opublikowana baza. Potwierdzenie rezerwacji idzie wyłącznie e-mailem. Numer telefonu jest zapisywany na serwerze i nie jest wysyłany jako SMS.

## Wdrożenie

Na serwerze produkcyjnym ustaw `DATABASE_URL` do PostgreSQL. Bez tego proces w trybie produkcyjnym nie trzyma danych między restartami. `APP_BASE_URL` musi być adresem `https://…` tej samej domeny, pod którą działa aplikacja. `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` oraz, gdy serwer poczty tego wymaga, `SMTP_USER` i `SMTP_PASSWORD` wskazują skrzynkę, z której wychodzą linki. Wartości trzymaj w środowisku procesu, nie w repozytorium.

```bash
npm ci
npm run build
npm start
```

`npm run build` wykonuje migracje. Aplikację wystaw za odwrotnym proxy z certyfikatem TLS.

## Testy

```bash
npm test
```

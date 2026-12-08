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

Hasło PostgreSQL ustaw w powłoce jako `POSTGRES_PASSWORD` i dopisz je tylko do lokalnego `.env` (nie commituj tego pliku). `npm run seed` wstawia dwie sale demonstracyjne; przy PGlite robi to migracja `002_seed_demo_rooms.sql`.

## Poczta i adres linków

Skopiuj `.env.example` do `.env`.

- `APP_BASE_URL` — początek linku potwierdzającego. Lokalnie może być `http://127.0.0.1:3847`. W środowisku docelowym podaj adres `https://…`.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` — serwer poczty. Opcjonalnie `SMTP_USER` i `SMTP_PASSWORD`.

Do testów lokalnych użyj [Mailpit](https://github.com/axllent/mailpit). Z Dockerem: `docker compose up -d` (SMTP `127.0.0.1:1025`, skrzynka `http://127.0.0.1:8025`). Bez Dockera uruchom binarkę `mailpit` z tymi samymi portami.

Link w wiadomości jest jednorazowy i ważny 15 minut. Otwarcie linku pokazuje podsumowanie; zapis następuje po przycisku „Potwierdź rezerwację”. Zgłoszenie oczekujące nie zajmuje terminu w kalendarzu.

## Sale i godziny

Godziny, krok 30 minut, strefa `Europe/Warsaw` i limity wysyłki są w `src/lib/booking-config.ts`.

Nowe sale dodaj migracją `insert` do tabeli `rooms`. Sale demonstracyjne mają w nazwie „(przykład)”. Aby przestały być widoczne, dodaj migrację z `update rooms set active = false where is_demo = true`. Nie usuwaj kolumn, których używa już opublikowana baza.

## Testy

```bash
npm test
```

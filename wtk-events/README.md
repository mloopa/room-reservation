# Kalendarz wydarzeń WTK

Publiczny kalendarz Wydziału Technologii Kosmicznych AGH oraz panel do publikowania wydarzeń. Aplikacja jest niezależna od rezerwacji sal: ma własny katalog, bazę SQLite, katalog grafik i usługę systemową.

## Uruchomienie lokalne

Wymagany jest Node.js 22.

```bash
cd wtk-events
cp .env.example .env
export $(grep -v '^#' .env | xargs)
npm start
```

Aplikacja słucha na `http://127.0.0.1:3851`. Testy:

```bash
npm test
```

## Konfiguracja

Sekrety i adres publiczny są w pliku środowiska, nie w repozytorium. Na serwerze jest to `/etc/wtk-events.env` (uprawnienia `600`).

| Zmienna | Znaczenie |
| --- | --- |
| `PORT` | Port usługi. Na serwerze: `3851`. |
| `HOST` | Adres nasłuchu. Na serwerze: `::`. |
| `DATA_DIR` | Katalog bazy i grafik. Na serwerze: `/var/lib/wtk-events`. |
| `APP_BASE_URL` | Publiczny adres `https://…` bez końcowego ukośnika. Trafia do linków kalendarza i pliku `.ics`. |
| `COOKIE_SECURE` | `1` za HTTPS. |

Baza to `DATA_DIR/events.db`. Grafiki są w `DATA_DIR/uploads`. Oba katalogi leżą poza `/opt/wtk-events`, więc wdrożenie kodu ich nie nadpisuje.

## Migracje

Schemat powstaje przy starcie usługi. Przy pustej bazie aplikacja dodaje sześć kategorii i szkic przykładu „Space Seminar: Space Biotechnology” (15 stycznia 2027, 14:00–15:00 czasu warszawskiego). Szkic nie jest widoczny publicznie. Kolejne uruchomienie nie resetuje kategorii ani wydarzeń.

## Pierwsze konto administratora

Konta powstają tylko z linii poleceń. Hasło ma co najmniej 12 znaków. To samo polecenie zmienia hasło istniejącej nazwy i unieważnia jej sesje.

```bash
DATA_DIR=/var/lib/wtk-events \
WTK_ADMIN_USER=komunikacja \
WTK_ADMIN_PASSWORD='haslo-co-najmniej-12-znakow' \
node /opt/wtk-events/scripts/create-admin.mjs
```

Nie zapisuj hasła w repozytorium ani w historii poleceń, jeżeli da się podać je przez `read`. Na serwerze pierwsze hasło leży wyłącznie w pliku dostępnym dla roota.

## Kopia i odtworzenie

Kopia obejmuje bazę oraz grafiki:

```bash
mkdir -p /var/backups/wtk-events
DATA_DIR=/var/lib/wtk-events node /opt/wtk-events/scripts/backup.mjs /var/backups/wtk-events
```

Odtworzenie:

```bash
systemctl stop wtk-events
rm -rf /var/lib/wtk-events/uploads
cp /var/backups/wtk-events/ZNACZNIK-CZASU/events.db /var/lib/wtk-events/events.db
cp -a /var/backups/wtk-events/ZNACZNIK-CZASU/uploads /var/lib/wtk-events/uploads
chown -R wtk-events:wtk-events /var/lib/wtk-events
systemctl start wtk-events
```

## Aktualizacja i wycofanie

Przed podmianą kodu zrób kopię danych i zachowaj poprzednią wersję aplikacji:

```bash
tar -C /opt -czf /var/lib/wtk-events/app-previous.tgz wtk-events
tar -xzf wtk-events.tgz -C /opt/wtk-events
chown -R root:root /opt/wtk-events
find /opt/wtk-events -type d -exec chmod 755 {} \;
find /opt/wtk-events -type f -exec chmod 644 {} \;
systemctl restart wtk-events
```

Wycofanie kodu, bez ruszania bazy i grafik:

```bash
systemctl stop wtk-events
rm -rf /opt/wtk-events
tar -xzf /var/lib/wtk-events/app-previous.tgz -C /opt
systemctl start wtk-events
```

Usługa `wtk-events` wstaje po restarcie serwera (`systemctl enable`). Rezerwacja sal jest osobną usługą `rezerwacje` na porcie 3847.

## Publikacja

Panel Mikrusa podpina domenę poleceniem `domena`, gdy coś już odpowiada na porcie:

```bash
domena wtk-events.bieda.it 3851
```

Adres `events.spacetech.agh.edu.pl` wymaga wpisu DNS u AGH, wskazującego na ten serwer. Bez niego certyfikat i proxy nie powstaną. Po ustawieniu DNS można powtórzyć `domena events.spacetech.agh.edu.pl 3851`.

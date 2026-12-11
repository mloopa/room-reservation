# Event calendar, Faculty of Space Technologies

Public calendar for the Faculty of Space Technologies at AGH University of Krakow, and a desk for publishing events. The app is separate from room booking: its own directory, SQLite database, image folder, and systemd service.

The public page opens on the month calendar. The interface is in English. Times are stored in UTC and shown in Europe/Warsaw.

Published events can be added to Google Calendar or Apple Calendar (iCal), or saved as an `.ics` file. The same three actions are on the calendar itself: Google subscribes to `webcal://…/calendar.ics`, iCal opens that address, and `/calendar.ics` downloads the file. Drafts and withdrawn events are left out of every link and file.

## Run locally

Node.js 22 is required.

```bash
cd wtk-events
cp .env.example .env
export $(grep -v '^#' .env | xargs)
npm start
```

The app listens on `http://127.0.0.1:3851`. Tests:

```bash
npm test
```

## Configuration

Secrets and the public address live in the environment file, not in the repository. On the server that file is `/etc/wtk-events.env` (mode `600`).

| Variable | Meaning |
| --- | --- |
| `PORT` | Service port. On the server: `3851`. |
| `HOST` | Bind address. On the server: `::`. |
| `DATA_DIR` | Database and images. On the server: `/var/lib/wtk-events`. |
| `APP_BASE_URL` | Public `https://…` address without a trailing slash. Used in calendar links and `.ics` files. |
| `COOKIE_SECURE` | `1` behind HTTPS. |

The database is `DATA_DIR/events.db`. Images are in `DATA_DIR/uploads`. Both sit outside `/opt/wtk-events`, so a code deploy does not overwrite them.

## Migrations

The schema is created when the service starts. A new database gets six categories and a draft example, “Space Seminar: Space Biotechnology” (15 January 2027, 14:00–15:00 Warsaw time). The draft is not public. Later starts do not reset categories or events. If a category still has its original Polish name or seed colour, startup renames it to the English catalogue and the Faculty colours. A category an editor has already renamed or recoloured is left as it is.

## First administrator

Accounts are created only from the command line. The password must be at least 12 characters. The same command changes the password of an existing name and ends that account’s sessions.

```bash
DATA_DIR=/var/lib/wtk-events \
WTK_ADMIN_USER=komunikacja \
WTK_ADMIN_PASSWORD='at-least-12-characters' \
node /opt/wtk-events/scripts/create-admin.mjs
```

Do not store the password in the repository or in shell history. On the server the first password is only in a file readable by root.

## Backup and restore

The backup includes the database and the images:

```bash
mkdir -p /var/backups/wtk-events
DATA_DIR=/var/lib/wtk-events node /opt/wtk-events/scripts/backup.mjs /var/backups/wtk-events
```

Restore:

```bash
systemctl stop wtk-events
rm -rf /var/lib/wtk-events/uploads
cp /var/backups/wtk-events/TIMESTAMP/events.db /var/lib/wtk-events/events.db
cp -a /var/backups/wtk-events/TIMESTAMP/uploads /var/lib/wtk-events/uploads
chown -R wtk-events:wtk-events /var/lib/wtk-events
systemctl start wtk-events
```

## Update and rollback

Before replacing the code, keep a copy of the data and of the previous application:

```bash
tar -C /opt -czf /var/lib/wtk-events/app-previous.tgz wtk-events
tar -xzf wtk-events.tgz -C /opt/wtk-events
chown -R root:root /opt/wtk-events
find /opt/wtk-events -type d -exec chmod 755 {} \;
find /opt/wtk-events -type f -exec chmod 644 {} \;
systemctl restart wtk-events
```

Roll the code back without touching the database or images:

```bash
systemctl stop wtk-events
rm -rf /opt/wtk-events
tar -xzf /var/lib/wtk-events/app-previous.tgz -C /opt
systemctl start wtk-events
```

The `wtk-events` service starts after a reboot (`systemctl enable`). Room booking is the separate `rezerwacje` service on port 3847.

## Publishing

The Mikrus panel attaches a domain with `domena` once something is listening:

```bash
domena wtk-events.bieda.it 3851
```

`events.spacetech.agh.edu.pl` needs a DNS record at AGH pointing at this server. Until that exists, the certificate and proxy cannot be created. After DNS is in place, run `domena events.spacetech.agh.edu.pl 3851`.

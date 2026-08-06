# softaware Kickertool

Desktop-first Web-App für das fortlaufende softaware Quartalsturnier.

## Implementierter Stand

- Next.js App Router, TypeScript und Tailwind CSS
- gemeinsamer Login mit bcrypt-Prüfung und signierter HttpOnly-Session
- geschützte App-Routen und deutscher Navigationsrahmen
- interaktiver Turnierarbeitsplatz aus dem UI-Prototyp
- reine, getestete Funktionen für Paarung, Ergebnisregeln, Statistiken und Rangliste
- D1-Startmigration mit den zentralen Tabellen und Eindeutigkeitsregeln
- authentifizierte, serverseitige D1-Lese- und Schreiboperationen für Turnier, Spieler, Spiele und Rangliste
- idempotenter Entwicklungs-Seed mit anonymisierten Spielern sowie abgeschlossenen und einem offenen Spiel
- erste Ansichten für Rangliste, Spielerprofile, Archiv und Import/Export
- produktive Spieler- und Turnierverwaltung mit Archiv, Wiedereröffnung und Zeitraumfiltern
- validierter, idempotenter Kickertool-JSON-Import mit Vorschau und Spielerzuordnung
- versionierter CSV-ZIP-Export und atomarer Re-Import als unveränderliches Archiv
- OpenNext-/Wrangler-Konfiguration für Cloudflare Workers

Die Ansichten lesen über das Cloudflare-Binding `DB` aus D1. Turnieränderungen laufen über authentifizierte Server Actions und werden direkt in D1 persistiert. Atomare Statements, transaktionale Batches und Datenbank-Constraints schützen konkurrierende Änderungen.

## Lokal starten

```powershell
Copy-Item .env.example .env.local
npm run db:migrate
npm run db:seed
npm run dev
```

Vorher `APP_PASSWORD_HASH` und `SESSION_SECRET` in `.env.local` setzen. Einen Hash erzeugt:

```powershell
node -e "require('bcryptjs').hash('dein-passwort', 12).then(console.log)"
```

Danach [http://localhost:3000](http://localhost:3000) öffnen.

## Prüfen

```powershell
npx playwright install chromium
npm run test
npm run test:e2e
npm run typecheck
npm run lint
npm run build
```

Die anonymisierte Import-Fixture wird auch separat geprüft:

```powershell
npm run test:fixture
```

Ein privater Realexport wird bewusst weder eingecheckt noch von der normalen Testsuite gelesen. Lege ihn beispielsweise unter dem ignorierten Ordner `private-fixtures` ab und starte die getrennte Prüfung:

```powershell
$env:KICKERTOOL_PRIVATE_EXPORT = Resolve-Path private-fixtures/export.json
npm run test:private-export
```

Die private Prüfung gibt ausschließlich aggregierte Anzahlen aus, keine Namen oder externen IDs.

## Datenbank

Die SQLite-kompatible D1-Migration liegt unter `db/migrations/0001_initial.sql`, der idempotente Entwicklungs-Seed unter `db/seeds/development.sql`. Die kurzen Befehle arbeiten lokal; die `:remote`-Varianten gegen die gebundene Cloudflare-Datenbank.

```powershell
npm run db:migrate
npm run db:seed
npm run db:migrate:remote
npm run db:seed:remote
```

## Cloudflare Workers

Die erste Veröffentlichung läuft direkt über den Push auf `main` und den GitHub-Actions-Workflow nach Produktion. Die produktive D1-Datenbank ist in Western Europe erstellt, migriert und an `DB` gebunden. Vor dem kontrollierten Realimport müssen die aktuell enthaltenen anonymisierten Entwicklungsdaten entfernt werden.

```powershell
npx wrangler login
npx wrangler d1 create softaware-kickertool --location weur --binding DB --update-config
npm run cf-typegen
npm run db:migrate:remote
npm run db:seed:remote

npx wrangler secret put APP_USERNAME
node -e "require('bcryptjs').hash('dein-passwort', 12).then(console.log)"
npx wrangler secret put APP_PASSWORD_HASH
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
npx wrangler secret put SESSION_SECRET

npm run deploy
```

Die beiden `node`-Befehle erzeugen Werte, die jeweils beim darauffolgenden `wrangler secret put` eingefügt werden. Ein Cloudflare-API-Token statt `wrangler login` benötigt mindestens Schreibrechte für Workers Scripts und D1.

```powershell
npm run cf-typegen
npm run build:cloudflare
npm run preview
npm run deploy
```

Secrets werden mit Wrangler im Cloudflare-Account gesetzt und nicht in `wrangler.jsonc` oder im Repository gespeichert. Die `database_id`, die `d1 create --update-config` einträgt, ist dagegen keine geheime Information.

Eine getrennte Preview-D1 ist für spätere Releases vorbereitet. Falls Preview aktiviert wird, müssen Secrets und Deployment ausdrücklich gegen die benannte Umgebung laufen:

```powershell
npm run db:migrate:preview
npm run db:seed:preview
npx wrangler secret put APP_USERNAME --env preview
npx wrangler secret put APP_PASSWORD_HASH --env preview
npx wrangler secret put SESSION_SECRET --env preview
npm run deploy:preview
```

Ohne `--env preview` zielen Wrangler-Befehle auf Produktion.

## UI-Prototyp

Der ursprüngliche, wegwerfbare Variantenvergleich bleibt unter `prototype/kickertool` erhalten und läuft mit `npm run prototype`.

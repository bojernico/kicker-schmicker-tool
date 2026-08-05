# softaware Kickertool

Desktop-first Web-App für das fortlaufende softaware Quartalsturnier.

## Implementierter erster Slice

- Next.js App Router, TypeScript und Tailwind CSS
- gemeinsamer Login mit bcrypt-Prüfung und signierter HttpOnly-Session
- geschützte App-Routen und deutscher Navigationsrahmen
- interaktiver Turnierarbeitsplatz aus dem UI-Prototyp
- reine, getestete Funktionen für Paarung, Ergebnisregeln, Statistiken und Rangliste
- PostgreSQL-Startmigration mit den zentralen Tabellen und Eindeutigkeitsregeln
- erste Ansichten für Rangliste, Spielerprofile, Archiv und Import/Export

Die Turnieroberfläche arbeitet in diesem Slice bewusst mit lokalen Beispieldaten. Die nächste Etappe ersetzt diese durch transaktionale Server Actions und Supabase/PostgreSQL.

## Lokal starten

```powershell
Copy-Item .env.example .env.local
npm run dev
```

Vorher `APP_PASSWORD_HASH` und `SESSION_SECRET` in `.env.local` setzen. Einen Hash erzeugt:

```powershell
node -e "require('bcryptjs').hash('dein-passwort', 12).then(console.log)"
```

Danach [http://localhost:3000](http://localhost:3000) öffnen.

## Prüfen

```powershell
npm run test
npm run typecheck
npm run lint
npm run build
```

## Datenbank

Die Migration liegt unter `db/migrations/0001_initial.sql`. Für die App-Laufzeit `DATABASE_URL` auf den Supabase-Pooler setzen; Migrationen verwenden `DIRECT_URL`.

## UI-Prototyp

Der ursprüngliche, wegwerfbare Variantenvergleich bleibt unter `prototype/kickertool` erhalten und läuft mit `npm run prototype`.

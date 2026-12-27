# 365 Push-up Challenge 2027

365 Tage. Jeden Tag eine mehr. Keine Ausreden. Tag N = N Liegestütze, 1. Januar bis 31. Dezember 2027 (Zeitzone Europe/Berlin), zusammen 66.795 pro Person.

**Technik:** React, TypeScript, Tailwind CSS, Framer Motion, Vite · Supabase (Anmeldung, Postgres, privater Videospeicher).

## Aufbau

| Ort | Inhalt |
| --- | --- |
| `supabase/migrations` | Datenbank, Rechte, Strafbuchung, Videospeicher |
| `src/api` | Datenvertrag (`types.ts`), Supabase-Anbindung, Demo-Backend |
| `src/lib` | Kalenderrechnung, Formatierung, Videoverkleinerung, Klänge |
| `src/components`, `src/pages` | Oberfläche |
| `public/media` | Gerenderte Studiofilme, Quellen in `CREDITS.md` |

Datum, Tagesziel, Rollen und Strafen bestimmt immer die Datenbank. Der Browser zeigt nur an.

## Lokal

```sh
npm install
npx supabase start          # braucht Docker, spielt die Migration ein
# .env.local anlegen mit VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY (Werte aus `npx supabase status`)
npm run dev
npm run dev -- --mode demo  # ohne Datenbank, mit erfundenen Daten
```

Tests: `npm test` (Logik), `npm run test:backend` (Regeln und Rechte gegen das lokale Supabase; **löscht lokale Testdaten**), `npm run e2e` (Browser gegen das lokale Supabase, **löscht ebenfalls lokale Testdaten**; braucht Playwright und den freien Port 4173). Beide nacheinander starten, nicht gleichzeitig.

## Veröffentlichen

1. Supabase-Projekt anlegen (Region Frankfurt), Migration einspielen (`npx supabase link`, `npx supabase db push`).
2. Unter *Authentication → URL Configuration* die Adresse der Webseite als Site URL und `https://…/**` als Redirect eintragen.
3. Hosting: `npm run build`, Ordner `dist`. `netlify.toml` und `wrangler.jsonc` liegen bei. `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` als Umgebungsvariablen setzen. Der Anon-Key ist für den Browser gedacht. Den **Service-Role-Key niemals** hier eintragen.
4. **Sofort selbst registrieren:** Das erste bestätigte Konto wird Admin. Alle weiteren schaltet der Admin frei.
5. In der Verwaltung den Betrag pro Fehltag festlegen. Vorher wird nichts gebucht.

## Betrieb

- Das kostenlose Supabase-Paket hat 1 GB Speicher und 50 MB pro Datei. Videos werden deshalb vor dem Hochladen verkleinert, geprüfte Videos schlägt die Verwaltung nach 14 Tagen zum Löschen vor.
- Supabase verschickt Mails ohne eigenen SMTP-Zugang nur sehr eingeschränkt. Für „Passwort vergessen“ einen SMTP-Dienst hinterlegen.
- Nur `pg_cron` oder ein Besuch der App lösen Strafbuchungen aus; beides ist beliebig oft wiederholbar, ohne doppelt zu buchen.

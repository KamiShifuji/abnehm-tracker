# Familie (Abnehm-Tracker)

Installierbare Familien-App (manifest.webmanifest, „Zum Home-Bildschirm“). Startbildschirm mit App-Raster, Tab-Leiste unten: Start · Suchen · Benachrichtigungen · Profil.

Kleine, private Gewichts-Tagebuch-Seite (statisches HTML/CSS/JS, Chart.js per CDN). Im Repo bleibt alles lesbar; nur die veröffentlichte Kopie wird verkleinert (siehe „Veröffentlichen & Ladezeit“).
Diese Seite enthält **keine Gewichtsdaten und keinen Token**.

- **Start (`index.html`):** Panda, Check-in-Fortschritt und große Buttons zu allen Unterseiten. Alte Links `index.html?date=…&slot=…` leiten auf `heute.html` weiter
- **Heute (`heute.html`):** Gewicht morgens (9:00) und abends (19:30) eintragen, fehlende Einträge der Woche nachtragen
- **Verlauf:** Diagramm mit Trendlinie, Ziel-Linie, Prognose
- **Woche:** Wochenübersicht Mo–So
- **Rezepte:** Wochenplan Mo–So (Shake, Mittag, Abendessen, Snack) plus alle Rezepte zum Durchstöbern; Bewertungen, „Gegessen“ und „Reste vom Vortag“ (an dem Tag nicht kochen; Zutaten entfallen beim nächsten Listen-Bau in `build_week.py --shop`)
- **Einstellungen:** einmalig den Zugangs-Token eintragen (liegt nur im `localStorage` des Browsers)

## Daten
Die Daten liegen in einem **privaten** Repo (`abnehm-tracker-daten`, Datei `weights.json`) und werden über die GitHub-Contents-API gelesen/geschrieben – mit einem fine-grained Personal Access Token, der **nur** auf dieses Daten-Repo (Contents: Read and write) berechtigt ist.

## Hinweis
Alle Nährwertangaben sind Schätzungen. Kein Ersatz für ärztliche Beratung.

## Einkaufsliste

`einkaufsliste.html` zeigt die Wocheneinkaufsliste aus `data/einkaufsliste.json` (Häkchen geräteübergreifend in `einkauf_status.json`, privat). Eingekauft wird samstags für die folgende Woche Mo–So (einmalig 5.12. für 5.–13.12.); die Liste baut `build_week.py --shop` am Freitagabend. Nicht in Discord. „Nicht kaufen“ zeigt Vorrat/Weggelassenes aus `vorrat.json` (privat). Preise sind Schätzungen („ca.“), Stand steht in der Datei.

## Finanzen

`finanzen.html` zeigt die Lebensmittel-Ausgaben pro Budgetmonat (500 € Lebensmittel + 100 € Süßes & Alkohol, eigene Tabelle für Unsicheres) aus `finanzen.json` im **privaten** Daten-Repo. Ein Budgetmonat beginnt am 27. des Vormonats; fällt der 27. auf ein Wochenende, am folgenden Montag (z. B. Dezember 2026 = 27.11.–27.12.). Ganz unten stehen zwei Ringe: **Sparen** (je Budgetmonat 100 €, 50 € von jedem, plus der Rest der Unternehmungen) und **Unternehmungen** (100 € im Monat für Spielepark, Museum & Co., extra verrechnet, zählt nicht zu Lebensmittel / Süßes & Alkohol). Der Rest eines abgeschlossenen Budgetmonats wandert beim Wechsel (27. bzw. Montag) automatisch ins Sparen: max(0, 100 − Ausgaben). Konfiguration in `finanzen.json` → `sparen_unternehmungen` (Startmonat, Beträge, Startbestand); Rechnung in `App.sparenUebersicht` (app.js). Bons als **Unternehmung** markierst du beim Hochladen auf der Einkaufsliste (Link „Unternehmung hochladen“ auf der Finanzseite). In diesem Repo liegen keine Rechnungsdaten. Welche Listen-Artikel schon gekauft sind, kommt aus `einkauf_status.json` (ebenfalls privat).

## Kalender

`kalender.html`: Familienkalender (Monat/Liste, Conny/Kami/Luca/Familie farbig, wöchentliche Wiederholung, .ics-Export). Daten in `kalender.json` im **privaten** Daten-Repo, gespeichert über den Token. `suche.html` durchsucht Apps, Rezepte, Einkaufsliste und Termine; `benachrichtigungen.html` zeigt offene Punkte (Gewicht, Budget) und Termine der nächsten 14 Tage. Der Tages-Check-in-Hinweis steht nur am Startbildschirm. Neue Termine speichern `von` (PIN-Profil); diese Person bekommt ca. 2 h vorher einen Discord-Ping (GitHub-Actions-Workflow im privaten Daten-Repo). Gewicht und Verlauf sind seit 30.11.2026 eine Seite (`heute.html`, `verlauf.html` leitet weiter).

## PIN-Anmeldung

`js/pin.js` sperrt jede Seite, bis ein Profil (Conny oder Kami) per 4-stelliger PIN gewählt ist. Gespeichert sind nur gesalzene SHA-256-Werte. Weil die Seite öffentlich und statisch ist, ist das nur ein Schutz vor Verwechseln und Hineintippen, keine echte Sicherheit. Die privaten Daten schützt weiterhin der GitHub-Token. Angemeldet bleibt man auf dem Gerät bis „Abmelden“ (Profil) bzw. bis 7 Tage ohne Nutzung; nach 5 falschen PINs 30 s Sperre.

## Bons hochladen

Nur auf der Einkaufsliste (`einkaufsliste.html#bon`) lassen sich Kassenbons als Foto oder PDF hochladen; die Finanzseite verlinkt nur dorthin.
Fotos werden am Gerät auf unter 2 MB verkleinert. Pro Upload entsteht im **privaten** Daten-Repo ein Branch `bon/<zeit>-<profil>`
mit den Dateien unter `rechnungen/eingang/` (plus je eine kleine JSON mit Laden, Notiz, wer hochgeladen hat) und ein
Pull Request „Bon: <Laden> <Datum>“. Der geöffnete Pull Request ist die Benachrichtigung – es wird nirgends regelmäßig nachgeschaut.
Offene Bon-PRs erscheinen unter „Wartet auf Verbuchung“. Nach dem Verbuchen wird der PR geschlossen und der Branch gelöscht.

Der Zugangs-Schlüssel braucht dafür zusätzlich **Pull requests: Read and write** (neben Contents: Read and write).

## Veröffentlichen & Ladezeit

- **Veröffentlichen:** `.github/workflows/pages.yml` baut bei jedem Push auf `main` eine Kopie nach `_site`, verkleinert dort `js/*.js` und `css/style.css` (esbuild `--minify`) und stellt sie auf GitHub Pages. Klappt das Verkleinern nicht, geht die lesbare Fassung online. Lokal testen geht weiter direkt mit diesem Ordner.
- **Version hochzählen:** bei jeder Änderung `CACHE = 'familie-vNNN'` in `sw.js` **und** alle `?v=NNN` in den HTML-Seiten gemeinsam erhöhen. Neue JS-Datei? Auch in die `JS`-Liste in `sw.js` eintragen.
- **Service Worker (`sw.js`):** HTML netzwerk-zuerst ohne HTTP-Cache (Updates kommen sicher an). JS/CSS/Manifest mit `?v=` der aktuellen Version werden beim Installieren vorgeladen und dann aus dem Cache geliefert; Schriften/Bilder/Icons aus dem Cache. Registriert wird erst nach dem Laden; neu geladen wird die Seite nur bei einem Update, nicht beim allerersten Installieren.
- **Daten schnell da:** `App.loadFile` holt jede Datei je Seite nur einmal gleichzeitig, fragt mit ETag (unverändert = 304) und merkt sich den letzten Stand im `localStorage` (`gh_raw_v1:<datei>`, nur auf dem Gerät). Start, Kalender, Rezepte, Finanzen, Merkzettel, Einkauf und Benachrichtigungen zeigen sofort diesen Stand und zeichnen nur neu, wenn der frische Stand anders ist.
- **Messung:** `perf/messen.js` im Arbeitsordner (Slow 4G, iPhone-Viewport), Test `tests/schnellstart-playwright.js`.

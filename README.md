# Familie (Abnehm-Tracker)

Installierbare Familien-App (manifest.webmanifest, „Zum Home-Bildschirm“). Startbildschirm mit App-Raster, Tab-Leiste unten: Start · Suchen · Benachrichtigungen · Profil.

Kleine, private Gewichts-Tagebuch-Seite (statisches HTML/CSS/JS, kein Build, Chart.js per CDN).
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

`finanzen.html` zeigt die Lebensmittel-Ausgaben pro Budgetmonat (500 € Lebensmittel + 100 € Süßes & Alkohol, eigene Tabelle für Unsicheres) aus `finanzen.json` im **privaten** Daten-Repo. Ein Budgetmonat beginnt am 27. des Vormonats; fällt der 27. auf ein Wochenende, am folgenden Montag (z. B. Dezember 2026 = 27.11.–27.12.). In diesem Repo liegen keine Rechnungsdaten. Welche Listen-Artikel schon gekauft sind, kommt aus `einkauf_status.json` (ebenfalls privat).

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

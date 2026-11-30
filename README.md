# Abnehm-Tracker

Kleine, private Gewichts-Tagebuch-Seite (statisches HTML/CSS/JS, kein Build, Chart.js per CDN).
Diese Seite enthält **keine Gewichtsdaten und keinen Token**.

- **Start (`index.html`):** Panda, Check-in-Fortschritt und große Buttons zu allen Unterseiten. Alte Links `index.html?date=…&slot=…` leiten auf `heute.html` weiter
- **Heute (`heute.html`):** Gewicht morgens (9:00) und abends (19:30) eintragen, fehlende Einträge der Woche nachtragen
- **Verlauf:** Diagramm mit Trendlinie, Ziel-Linie, Prognose
- **Woche:** Wochenübersicht Mo–So
- **Rezepte:** Wochenplan Mo–So (Shake, Mittag, Abendessen, Snack) plus alle Rezepte zum Durchstöbern; Bewertungen und „Gegessen“-Häkchen
- **Einstellungen:** einmalig den Zugangs-Token eintragen (liegt nur im `localStorage` des Browsers)

## Daten
Die Daten liegen in einem **privaten** Repo (`abnehm-tracker-daten`, Datei `weights.json`) und werden über die GitHub-Contents-API gelesen/geschrieben – mit einem fine-grained Personal Access Token, der **nur** auf dieses Daten-Repo (Contents: Read and write) berechtigt ist.

## Hinweis
Alle Nährwertangaben sind Schätzungen. Kein Ersatz für ärztliche Beratung.

## Einkaufsliste

`einkaufsliste.html` zeigt die Wocheneinkaufsliste aus `data/einkaufsliste.json` (Haken nur lokal im Browser). Dieselbe Datei wird von `post_shopping.py` für den Discord-Post genutzt. Preise sind Schätzungen („ca.“), Stand steht in der Datei.

## Finanzen

`finanzen.html` zeigt die Lebensmittel-Ausgaben pro Monat (Budget 500 € Lebensmittel + 100 € Süßes & Alkohol, eigene Tabelle für Unsicheres) aus `finanzen.json` im **privaten** Daten-Repo. In diesem Repo liegen keine Rechnungsdaten. Welche Listen-Artikel schon gekauft sind, kommt aus `einkauf_status.json` (ebenfalls privat).

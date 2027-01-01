# Bürozettel

Private Haushalts-App für Fristen, Verträge, Fixkosten, Autos, Gesundheit und Müllabholung. Hier liegt nur der Programmcode. Die Daten liegen in Firebase und sind nur nach Anmeldung mit einem freigeschalteten Google-Konto lesbar.

- `index.html`: die App
- `bz.js`: Anmeldung und Daten über Firebase, Anhänge über Google Drive, Fristen über Google Kalender
- `config.js`: Zugangsdaten des Firebase-Projekts (nicht geheim)
- `server/worker.js`: Cloudflare Worker, der Drive und Kalender dauerhaft verbunden hält. Er speichert nichts und braucht vier Einstellungen: `GOOGLE_ID`, `GOOGLE_GEHEIM`, `SCHLUESSEL` (mindestens 32 zufällige Zeichen), `ERLAUBT` (Adressen mit Komma). Geheimnisse gehören nur nach Cloudflare, nie hierher
- `sw.js`, `manifest.webmanifest`: Installation und Start ohne Netz
- `firestore.rules`: Vorlage für die Zugriffsregeln, ohne echte Adressen

Anhänge liegen im Google Drive der Person, die sie hochlädt. Die App sieht dort nur Dateien, die sie selbst angelegt hat. Was in der App ins Archiv kommt, verschiebt sie nach „Bürozettel/Archiv“ und beim Zurückholen wieder zurück (`ordnen` in `index.html`).

Fristen überträgt die App in Google Kalender, solange sie offen und verbunden ist. Sie ändert dort nur Termine, die sie selbst angelegt hat. Monatliche und vierwöchentliche Abbuchungen bleiben in der App, außer beim Eintrag steht „Kalendereintrag“ auf Ja.

## Import

Einstellungen → Daten importieren. Der Text ist JSON, alle Listen sind freiwillig. Personen und Autos stehen mit Namen darin. Keine IBANs, Passwörter oder PINs.

```json
{
  "buerozettel": 1,
  "autos": [{ "name": "Beispielauto", "plate": "XX-AB 123", "ez": "2018-05-01", "km": 80000, "who": "Gemeinsam" }],
  "eintraege": [
    { "kind": "vertrag", "title": "Handyvertrag", "provider": "Beispiel", "who": "Gemeinsam", "amount": 19.99, "every": 1, "cat": "Internet und Handy", "date": "2027-06-30", "notice": "1m", "renew": 1, "lead": [30, 3], "note": "" },
    { "kind": "kosten", "title": "Miete", "amount": 900, "every": 1, "cat": "Wohnen" },
    { "kind": "geraet", "title": "TÜV", "obj": "Beispielauto", "date": "2027-05-31", "repeat": 24 },
    { "kind": "gesund", "title": "Zahnarzt", "who": "Name der Person", "date": "2027-03-01", "repeat": 6 }
  ],
  "verlauf": [{ "area": "geraet", "obj": "Beispielauto", "title": "Ölwechsel", "date": "2026-03-12", "km": 78000, "provider": "Werkstatt", "amount": 149, "note": "" }],
  "muell": [{ "name": "Restmüll", "start": "2027-01-05", "weeks": 2 }, { "name": "Papier", "dates": ["2027-01-12", "2027-02-09"] }]
}
```

- `every`: 1, 3, 6 oder 12 Monate, 28 bedeutet alle 4 Wochen (28 Tage). `notice`: 0m, 2w, 4w, 1m, 6w, 2m, 3m, 6m. `renew`: 0, 1, 3, 6, 12, 24 Monate. `repeat`: 0, 1, 3, 6, 12, 24, 36, 48, 60, 120 Monate. `lead`: 60, 30, 14, 3 Tage.
- `date` ist bei Verträgen das Laufzeitende, bei Kosten die nächste Abbuchung. Verträge können die nächste Abbuchung zusätzlich in `pay` haben.
- `cat`: Wohnen, Energie, Versicherung, Internet und Handy, Auto, Mobilität, Abos, Unterhaltung, Sport und Verein, Kontoführung, Sparen, Sonstiges.
- `area` im Verlauf: geraet oder gesund.
- Tonnen mit `"still": true` stehen am Abholtag ohne Erinnerung im Kalender, mit `"still": "app"` nur in der App. Ohne Angabe stehen sie ebenfalls am Abholtag, mit Erinnerung am Vorabend um 19 Uhr.
- Zählerstände stehen im `verlauf` mit `area: "geraet"`, `title` (z. B. Strom), `date`, `stand` (Zahl) und freiwillig `einheit` (kWh, m³ …) und `nr` (Zählernummer).
- `autos` mit `"bereich": true` legt einen eigenen Bereich an, zum Beispiel Wohnung.
- Jeder Eintrag in `eintraege` und `verlauf` kann `anhang` haben: `[{ "name", "typ": "image/jpeg", "daten": Base64 }]`. Die Dateien kommen beim Übernehmen in Google Drive.
- Einträge können in `link` die Adresse des Kundenbereichs haben.
- Autos und alle Einträge können `note` haben. Mit `"vorschlag": true` ist eine Zeile in der Vorschau erst einmal nicht angehakt.
- Einträge im `verlauf` mit `"akte": true` sind dauerhafte Infos und brauchen kein Datum, nur `title` und `note`.

## Export

Einstellungen → Import und Export. „Sicherung“ ist eine JSON-Datei mit allen Daten, die sich über den Import wieder einlesen lässt: Es wird nur angelegt, was fehlt. PDF und Excel baut `export.js` im Browser. Für PDF liegen in `lib/` jsPDF und jsPDF-AutoTable (MIT-Lizenz). Anhänge bleiben in Google Drive.

`import-skill.md` ist die Vorlage für den Import-Skill. Die App setzt beim Speichern oder Kopieren die Namen ein. Ändert sich das Importformat, diese Datei mit anpassen.

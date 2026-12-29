# Bürozettel

Private Haushalts-App für Fristen, Verträge, Fixkosten, Autos, Gesundheit und Müllabholung. Hier liegt nur der Programmcode. Die Daten liegen in Firebase und sind nur nach Anmeldung mit einem freigeschalteten Google-Konto lesbar.

- `index.html`: die App
- `bz.js`: Anmeldung und Daten über Firebase, Anhänge über Google Drive, Fristen über Google Kalender
- `config.js`: Zugangsdaten des Firebase-Projekts (nicht geheim)
- `sw.js`, `manifest.webmanifest`: Installation und Start ohne Netz
- `firestore.rules`: Vorlage für die Zugriffsregeln, ohne echte Adressen

Anhänge liegen im Google Drive der Person, die sie hochlädt. Die App sieht dort nur Dateien, die sie selbst angelegt hat.

Fristen überträgt die App in Google Kalender, solange sie offen und verbunden ist. Sie ändert dort nur Termine, die sie selbst angelegt hat.

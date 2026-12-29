# Bürozettel

Private Haushalts-App für Fristen, Verträge, Fixkosten, Autos, Gesundheit und Müllabholung. Hier liegt nur der Programmcode. Die Daten liegen in Firebase und sind nur nach Anmeldung mit einem freigeschalteten Google-Konto lesbar.

- `index.html`: die App
- `bz.js`: Anmeldung und Daten über Firebase, Anhänge über Google Drive
- `config.js`: Zugangsdaten des Firebase-Projekts (nicht geheim)
- `sw.js`, `manifest.webmanifest`: Installation und Start ohne Netz
- `firestore.rules`: Vorlage für die Zugriffsregeln, ohne echte Adressen

Anhänge liegen im Google Drive der Person, die sie hochlädt. Die App sieht dort nur Dateien, die sie selbst angelegt hat.

Geplant: Fristen direkt in Google Kalender.

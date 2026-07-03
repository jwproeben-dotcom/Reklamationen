# Sicherheits-Checkliste für den Produktiveinsatz

## Nicht direkt in GitHub Pages speichern

Niemals in `index.html`, `app.js`, GitHub oder anderen öffentlichen Dateien ablegen:

- Passwörter
- Client-Secrets
- Refresh-Tokens
- Service-Account-Zugangsdaten
- API-Schlüssel
- interne Business-Central-Endpoints mit Schreibrechten

## Authentifizierung

Empfehlung:

- Login über Microsoft Entra ID
- Rollen und Gruppen pro Außendienstteam
- API-Proxy prüft Benutzer und Berechtigungen
- Least-Privilege-Prinzip: nur lesen/schreiben, was wirklich nötig ist

## Datenschutz

Reklamationsfotos können personenbezogene oder vertrauliche Informationen enthalten, zum Beispiel:

- Baustellenansichten
- Kennzeichen
- Gesichter
- private Räume
- Kundennamen oder Projektadressen

Deshalb produktiv klären:

- Rechtsgrundlage
- Aufbewahrungsfrist
- Löschkonzept
- Zugriffskonzept
- Protokollierung
- Speicherort in der EU
- Umgang mit Exporten

## Fotos

- Dateigröße begrenzen
- Dateitypen prüfen
- Bilder serverseitig neu encodieren
- Metadaten/EXIF nach Bedarf entfernen
- Viren-/Malware-Prüfung für Uploads prüfen
- keine öffentlichen Bild-URLs ohne Schutz

## Spracheingabe und KI

Wenn Spracheingabe oder KI-Textglättung genutzt wird:

- klären, ob Audiodaten den Browser/Herstellerdienst verlassen
- keine unnötigen personenbezogenen Daten diktieren
- KI-Ausgabe als Vorschlag behandeln, nicht blind übernehmen
- Protokollierung und Datenverarbeitung dokumentieren

## Betrieb

- HTTPS erzwingen
- CORS nur für eure Domains erlauben
- Rate-Limiting
- Monitoring
- Backup
- Fehlerprotokolle ohne sensible Inhalte
- getrennte Test- und Produktivumgebung

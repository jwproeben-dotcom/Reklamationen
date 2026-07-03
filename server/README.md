# Optionaler Backend-Proxy – Beispiel

Dieser Ordner enthält eine grobe Node/Express-Vorlage für die spätere Business-Central-Anbindung.

Wichtig: Das ist bewusst **kein fertiges Produktivbackend**, sondern eine technische Skizze.

## Warum Backend?

GitHub Pages kann nur statische Dateien ausliefern. Für Business Central braucht ihr aber einen sicheren Server, der:

- OAuth2/Microsoft-Entra-Token holt
- Rechte prüft
- Business-Central-Endpoints kapselt
- Fotos speichert
- Reklamationen schreibt
- Fehler protokolliert

## Start der Beispielvorlage

```bash
cd server
cp .env.example .env
npm install
npm run dev
```

Dann `.env` mit euren echten Daten füllen.

## Benötigte Abstimmung

Mit eurem Business-Central-Admin oder Partner klären:

- Tenant ID
- Environment, z. B. Production oder Sandbox
- Company ID
- App Registration in Microsoft Entra ID
- Berechtigungen in Business Central
- konkrete API-Endpunkte oder Custom-AL-API

# ReklaMobil – Reklamations-App Prototyp

Fertiger Teststand für eine mobile Reklamations-Web-App mit optionalem Business-Central-Backend.

## Ganz einfacher Test ohne Installation

`index.html` doppelklicken. Dann läuft die App im Demo-Modus mit Beispieldaten.

Demo-Nummern:

- `RA-10042`
- `LS-2026-0412`
- `RA-10077`
- `LS-2026-0520`
- `RA-10110`

## Test mit Backend

Damit testet ihr den realistischeren Ablauf über eine API:

```bash
cd server
npm install
cp .env.example .env
npm start
```

Dann öffnen:

```text
http://localhost:8787
```

Das Backend läuft zuerst im `MOCK_MODE=true`. Es sucht weiterhin in Demo-Daten, nimmt Reklamationen aber über `/api/claims` entgegen und speichert sie in `server/claims-db.json`.

## Business Central aktivieren

In `server/.env` später umstellen:

```text
MOCK_MODE=false
TENANT_ID=...
CLIENT_ID=...
CLIENT_SECRET=...
BC_ENVIRONMENT=Production
BC_COMPANY_ID=...
ALLOWED_ORIGIN=https://eure-app-domain.de
```

Für das Schreiben echter Reklamationen empfiehlt sich eine eigene Business-Central-AL-Custom-API. Details stehen in:

- `server/README.md`
- `docs/business-central-integration.md`
- `docs/security-checklist.md`

## Was schon drin ist

- Mehrstufiger mobiler Prozess
- Weinrotes, klares Design
- Auftrag/Lieferschein suchen
- Kunde und Produktposition auswählen
- Beschreibung per Tastatur oder Spracheingabe
- Text lesbar machen
- Fotoaufnahme/Upload
- Dropdown für Fehlerbild:
  - Farbabweichung
  - Krakelein
  - Fehlverladung
  - Maßhaltigkeit
  - Kantenabplatzer
  - Sonstiges
- Kein nerviges Hochscrollen nach jeder Eingabe
- JSON-Export
- Backend-Gerüst für OAuth2 und Business Central

## Wichtig

Die produktive Business-Central-Anbindung braucht eure echten Systemdaten: Tenant, Umgebung, Company-ID, Entra-App und das konkrete Feld-/Tabellenmodell. Diese Zugangsdaten gehören nur ins Backend, niemals in die Web-App.

## Produktionscharge

Nach der Produktauswahl ist die Produktionscharge ein Pflichtschritt. Die App zeigt maximal drei dem Produkt zugeordnete Chargen aus Business Central. Über „Nicht aufgeführt – selbst eintragen“ kann die tatsächlich auf dem Palettenetikett sichtbare Bezeichnung, zum Beispiel `HDW 3`, erfasst werden. Die Reklamation speichert zusätzlich, ob die Charge aus Business Central gewählt oder manuell eingegeben wurde.


## Version 1.2 – Korrekturen

- Die Seite behält bei jeder Eingabe und Auswahl ihre aktuelle Scrollposition.
- Die Produktionscharge wird erst nach der Produktauswahl angezeigt.
- Die Chargenliste stammt ausschließlich aus der zuvor ausgewählten Produktposition.
- Pro Produkt werden maximal drei BC-Chargen angeboten; eine manuelle Eingabe bleibt möglich.
- Der Service Worker wurde aktualisiert, damit nicht versehentlich eine alte App-Version aus dem Browser-Cache geladen wird.

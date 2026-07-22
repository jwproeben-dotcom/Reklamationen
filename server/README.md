# ReklaMobil Backend mit Business-Central-Adapter

Dieses Backend ist die sichere Zwischenschicht zwischen Web-App und Microsoft Dynamics 365 Business Central.

## Sofort lokal testen

```bash
cd server
npm install
cp .env.example .env
npm start
```

Danach im Browser öffnen:

```text
http://localhost:8787
```

Im Standard steht `MOCK_MODE=true`. Damit laufen Suche, Textglättung und Absenden ohne Business-Central-Zugangsdaten. Gesendete Reklamationen werden lokal in `server/claims-db.json` gespeichert.

## Echte Business-Central-Anbindung

1. In Microsoft Entra eine App-Registrierung anlegen.
2. Client Secret erzeugen.
3. Der App Zugriff in Business Central geben.
4. `.env` anpassen:

```text
MOCK_MODE=false
TENANT_ID=...
CLIENT_ID=...
CLIENT_SECRET=...
BC_ENVIRONMENT=Production
BC_COMPANY_ID=...
ALLOWED_ORIGIN=https://eure-app-domain.de
```

Die Auftragssuche nutzt im Beispiel die Standard-API `salesOrders` mit `salesOrderLines`. Lieferscheinlogik, Chargen, Baustellenfelder oder echte Reklamationsobjekte sind in vielen Navision-/Business-Central-Systemen individuell. Dafür ist meistens eine eigene AL Custom API sauberer.

## Reklamationen nach Business Central schreiben

Für produktives Schreiben ist vorgesehen, dass euer BC-Partner eine Custom API Page bereitstellt, zum Beispiel für eine Tabelle `ReklaMobil Claim`. Danach tragt ihr den Pfad ein:

```text
BC_RECLAMATION_API_PATH=/companies(<companyId>)/reklamobil/claims/v1.0/claims
```

Ohne diesen Pfad nimmt das Backend Reklamationen sicher entgegen und speichert sie lokal, schreibt aber noch nicht nach Business Central.

## Warum Backend?

Secrets dürfen nie in `index.html` oder JavaScript-Dateien stehen. Der Browser ruft nur dieses Backend auf. Das Backend holt per OAuth2 ein Token und spricht mit Business Central.

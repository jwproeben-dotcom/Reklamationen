# Business-Central-Integration – Entwurf

Dieser Prototyp trennt bewusst zwischen Frontend und produktiver Schnittstelle.

## Zielbild

```text
Außendienstgerät
  ↓ HTTPS
Web-App / PWA
  ↓ HTTPS + Benutzer-Token
Eigener API-Proxy
  ↓ OAuth2 / Microsoft Entra ID
Dynamics 365 Business Central API / OData / Custom API
```

## Warum ein API-Proxy?

Eine statische Web-App auf GitHub Pages kann keine Geheimnisse schützen. Alles, was in JavaScript steht, kann der Nutzer im Browser sehen. Deshalb gehören folgende Dinge nicht in die App:

- Client Secret
- Service-Account-Zugang
- Business-Central-Tenant-ID, wenn nicht öffentlich gewünscht
- interne Tabellen-/Endpoint-Details
- Schreibrechte auf Business Central

Der Proxy übernimmt Authentifizierung, Rechteprüfung, Mapping und Logging.

## Leseseite: Auftrag/Lieferschein finden

Mögliche API-Strategien:

1. Standard-API von Business Central nutzen, wenn die benötigten Felder reichen.
2. OData-Webservice veröffentlichen, wenn eine vorhandene Seite/Query genügt.
3. Eigene AL-API-Page bauen, wenn Auftrag, Lieferschein, Kunde, Baustelle und Positionen in einer optimierten Struktur gebraucht werden.

Die App erwartet im Frontend ungefähr dieses Format:

```json
{
  "id": "ord-10042",
  "orderNo": "RA-10042",
  "deliveryNoteNo": "LS-2026-0412",
  "customerNo": "K-1842",
  "customerName": "Bauzentrum Rhein-Ruhr GmbH",
  "project": "Neubau Mehrfamilienhaus Essen-Rüttenscheid",
  "address": "Rüttenscheider Straße 212, 45131 Essen",
  "contact": "Herr König",
  "items": [
    {
      "id": "item-10042-1",
      "itemNo": "PL-ARB-60x60",
      "description": "Feinsteinzeug Arbon weinrot matt, 60 × 60 cm",
      "quantity": "48 Kartons",
      "batch": "CH-26-0619-A",
      "dimensions": "60 × 60 × 1 cm"
    }
  ]
}
```

## Schreibseite: Reklamation speichern

Beim Absenden erzeugt die App ein JSON-Objekt mit:

- Reklamations-ID
- Zeitstempel
- Kunden- und Belegdaten
- Artikelposition
- Fehlerbild
- Beschreibung
- Fotos als komprimierte JPEG-Data-URLs

Produktiv sollten Fotos wahrscheinlich nicht dauerhaft als Data-URL in Business Central gespeichert werden. Besser:

1. Foto an Backend senden.
2. Backend prüft Größe/Dateityp.
3. Backend speichert Foto in SharePoint, Azure Blob Storage, DMS oder als Business-Central-Anhang.
4. Backend speichert nur die Referenz/URL an der Reklamation.

## Mögliche Business-Central-Objekte

Je nach Prozess kann eine Reklamation abgebildet werden als:

- Custom-Tabelle „Reklamation“
- Serviceauftrag
- Verkaufsreklamation / Rücksendung
- CRM-/Ticket-System
- SharePoint-Liste plus Business-Central-Verknüpfung
- Power-Automate-Flow mit Genehmigung

Die richtige Variante hängt davon ab, ob ihr Waren zurücknehmt, Ersatz liefert, Gutschriften erstellt oder nur Qualitätsdaten auswertet.

## Frontend auf API-Modus umstellen

In `index.html` steht aktuell:

```js
window.CLAIM_APP_CONFIG = {
  mode: "mock",
  apiBaseUrl: "",
  aiCleanupEndpoint: "",
  companyName: "Muster GmbH"
};
```

Für einen echten Proxy zum Beispiel:

```js
window.CLAIM_APP_CONFIG = {
  mode: "api",
  apiBaseUrl: "https://reklamation-api.eure-domain.de/api",
  aiCleanupEndpoint: "https://reklamation-api.eure-domain.de/api/clean-description",
  companyName: "Eure Firma"
};
```

Danach muss `assets/app.js` für die Auftragssuche noch so erweitert werden, dass statt `assets/mock-data.js` der Proxy-Endpunkt genutzt wird, zum Beispiel:

```text
GET /api/orders?number=LS-2026-0412
POST /api/claims
POST /api/clean-description
```

Im aktuellen Prototyp ist nur `POST /claims` bereits vorbereitet.

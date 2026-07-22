# Business-Central-Integration: Zielbild

## Architektur

```text
Außendienst iPhone/Web-App
        |
        | HTTPS, keine Secrets im Browser
        v
ReklaMobil Backend / API Proxy
        |
        | OAuth2 Service-to-Service
        v
Microsoft Dynamics 365 Business Central
```

## Fertig enthalten

- Web-App mit Weinrot-Design und mobilfreundlichem Reklamationsprozess
- Dropdown für Farbabweichung, Krakelein, Fehlverladung, Maßhaltigkeit, Kantenabplatzer und Sonstiges
- Spracheingabe/Textglättung im Browser beziehungsweise über Backend-Endpunkt
- Fotoaufnahme/-Upload mit Bildverkleinerung im Browser
- Backend-Endpunkte:
  - `GET /api/health`
  - `GET /api/orders?number=...`
  - `POST /api/claims`
  - `POST /api/clean-description`
- Mock-Modus zum sofortigen Testen ohne Zugangsdaten
- Business-Central-OAuth2-Gerüst über Microsoft Entra App Registration

## Noch projektspezifisch zu klären

- Heißt eure Nummer im System Auftrag, Lieferschein, gebuchte Verkaufslieferung oder Sonderfeld?
- Wo sollen Reklamationen in Business Central landen: eigene Tabelle, Serviceauftrag, Verkaufsreklamation, CRM-Ticket oder externe Datenbank?
- Wo sollen Fotos liegen: SharePoint, Azure Blob Storage, Business-Central-Anhang oder DMS?
- Welche Benutzer dürfen Reklamationen sehen/erstellen?
- Welche Felder braucht die Auswertung später zusätzlich: Dringlichkeit, Ursache, Verursacher, Baustelle steht ja/nein?

## Empfehlung

Für den produktiven Betrieb sollte eine kleine AL Extension erstellt werden:

- API Page `reklamobilClaims`
- Tabelle `ReklaMobil Claim Header`
- Tabelle `ReklaMobil Claim Photo` oder Linktabelle zu SharePoint/Azure Blob
- Felder für Auftrag, Lieferschein, Debitor, Artikel, Charge, Fehlerbild, Beschreibung, Status, Ersteller, Zeitstempel

Das Backend in `server/business-central-proxy.mjs` ist so vorbereitet, dass es an diese Custom API posten kann.

# ReklaMobil – Web-App-Prototyp für Reklamationen

Dies ist ein direkt lauffähiger Prototyp für euren Reklamationsprozess im Außendienst.

Die App läuft ohne Build-Schritt als statische Web-App. Du kannst den Ordner in ein GitHub-Repository hochladen und über GitHub Pages veröffentlichen.

## Was die Demo kann

- Suche über Auftragsnummer oder Lieferscheinnummer
- Anzeige des gefundenen Kunden/Auftrags
- Auswahl der betroffenen Produktposition
- Problembeschreibung per Text und, wenn der Browser es unterstützt, per Spracheingabe
- einfache Textglättung für diktierte Texte
- Fotoupload bzw. Kamerazugriff auf Mobilgeräten
- Dropdown/Kachelauswahl für Fehlerbilder:
  - Farbabweichung
  - Krakelein
  - Fehlverladung
  - Maßhaltigkeit
  - Kantenabplatzer
  - Sonstiges
- Zusammenfassung und lokales Speichern als Demo-Reklamation
- Export der Reklamation als JSON-Datei

## Wichtige Demo-Nummern

Zum Testen kannst du diese Nummern eingeben:

- `RA-10042`
- `LS-2026-0412`
- `RA-10077`
- `LS-2026-0520`
- `RA-10110`
- `LS-2026-0631`

## Schnell starten

### Variante A: Direkt auf GitHub Pages

1. ZIP entpacken.
2. Alle Dateien in ein neues GitHub-Repository hochladen.
3. In GitHub unter **Settings → Pages** die Veröffentlichung aus dem Branch `main` und dem Ordner `/root` aktivieren.
4. Die angezeigte GitHub-Pages-URL öffnen.

### Variante B: Lokal testen

In dem entpackten Ordner ein Terminal öffnen und starten:

```bash
python3 -m http.server 8080
```

Dann im Browser öffnen:

```text
http://localhost:8080
```

Ein Doppelklick auf `index.html` kann je nach Browser funktionieren, ist für Kamera/Spracheingabe aber nicht ideal. Besser ist ein lokaler Webserver oder GitHub Pages mit HTTPS.

## Was noch nicht produktiv ist

Diese Demo ist bewusst noch **nicht** mit Business Central/Navision verbunden. Sie nutzt lokale Beispieldaten aus:

```text
assets/mock-data.js
```

Beim Absenden wird die Reklamation in der Demo nur im Browser gespeichert. Es werden keine echten Daten an Microsoft Dynamics 365 Business Central, Navision oder einen Server übertragen.

Bitte vor einem Produktivtest keine echten Kunden-, Auftrags- oder Fotodaten eingeben, solange kein geschütztes Backend eingerichtet ist.

## Wo du das Design anpasst

Farben, Abstände und Layout liegen in:

```text
assets/styles.css
```

Die Hauptfarbe ist aktuell Weinrot:

```css
--wine-700: #781b32;
```

## Wo du die Fehlerbilder änderst

Die Fehlerbilder stehen in:

```text
assets/app.js
```

Dort nach `PROBLEM_CATEGORIES` suchen.

## Wie die echte Business-Central-Anbindung gedacht ist

Für eine echte Integration sollte die Web-App nicht direkt aus dem Browser mit Business Central sprechen. Besser ist dieser Aufbau:

```text
iPhone/Web-App → eigener sicherer API-Proxy → Business Central API
```

Warum?

- Zugangsdaten und Client-Secrets dürfen niemals in JavaScript-Dateien oder GitHub Pages liegen.
- Der Proxy kann Microsoft-Entra/OAuth-Authentifizierung übernehmen.
- Der Proxy kann prüfen, ob der Außendienstmitarbeiter nur erlaubte Kunden/Aufträge sieht.
- Fotos können kontrolliert gespeichert, verkleinert und mit der Reklamation verknüpft werden.
- Fehler und API-Logs bleiben intern nachvollziehbar.

Im Ordner `server/` liegt ein Beispiel, wie ein Node/Express-Proxy grundsätzlich aussehen kann. Das ist noch keine fertige Produktivschnittstelle, sondern eine Vorlage für euren Entwickler oder Business-Central-Partner.

## Realistische Aufwandsschätzung

Grobe Orientierung:

| Ausbaustufe | Typischer Aufwand |
| --- | ---: |
| Klickbarer Prototyp wie diese Version | 0,5–2 Tage |
| MVP mit Login, Backend, sauberem Speichern und einfachen Auswertungen | ca. 1–3 Wochen |
| Saubere Business-Central-Integration mit Auth, API-Mapping, Fotos, Rollen/Rechten, Tests und Betrieb | ca. 3–8 Wochen |
| Sehr tiefe Navision-/On-Prem-Anpassung oder Custom-AL-Objekte | abhängig vom Bestandssystem |

Der größte Aufwand ist nicht die Oberfläche, sondern Authentifizierung, Datenmodell, Rechte, Business-Central-Felder, Fotoablage, Prozessfreigaben und Tests mit echten Sonderfällen.

## Produktiv-Checkliste

Vor einem echten Einsatz klären:

- Gibt es Business Central Online oder Navision/Business Central On-Prem?
- Welche Belegart ist führend: Auftrag, Lieferschein, gebuchte Lieferung, Rechnung?
- Wo sollen Reklamationen in Business Central landen: bestehende Tabelle, Serviceauftrag, Rücksendung, Custom-Tabelle?
- Wo werden Fotos gespeichert: Business Central Anhang, SharePoint, Azure Blob Storage oder DMS?
- Welche Mitarbeiter dürfen welche Kunden/Aufträge sehen?
- Soll offline erfasst und später synchronisiert werden?
- Wie lange dürfen Fotos und Reklamationsdaten gespeichert werden?
- Welche Auswertungen braucht ihr später wirklich?

## Dateien

```text
index.html                         Hauptseite
assets/app.js                      App-Logik
assets/styles.css                  Design
assets/mock-data.js                Demo-Aufträge und Demo-Positionen
assets/icon.svg                    App-Icon
manifest.webmanifest               PWA-Metadaten
service-worker.js                  einfacher Offline-Cache
docs/business-central-integration.md
docs/security-checklist.md
server/business-central-proxy.example.mjs
server/README.md
```

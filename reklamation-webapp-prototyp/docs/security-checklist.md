# Sicherheits-Checkliste

- Keine Business-Central-Secrets im Browser, in GitHub Pages oder in `index.html` speichern.
- OAuth2/Entra App Registration verwenden, keine Basic Auth/Web-Service-Access-Keys.
- `ALLOWED_ORIGIN` im Backend auf eure echte App-Domain setzen.
- HTTPS erzwingen.
- Payload serverseitig validieren.
- Fotos nicht unbegrenzt als Base64 in Business Central speichern; besser SharePoint/Azure Blob/DMS und nur Link speichern.
- Rechte der Entra-App minimal halten.
- Logging ohne personenbezogene Details und ohne Foto-Base64 betreiben.
- Für produktive Nutzung Benutzer-Login ergänzen, damit nicht jeder mit der URL Reklamationen absenden kann.

import "dotenv/config";
import express from "express";
import cors from "cors";
import { ConfidentialClientApplication } from "@azure/msal-node";

const requiredEnv = [
  "TENANT_ID",
  "CLIENT_ID",
  "CLIENT_SECRET",
  "BC_ENVIRONMENT",
  "BC_COMPANY_ID"
];

for (const key of requiredEnv) {
  if (!process.env[key]) {
    console.warn(`Missing environment variable: ${key}`);
  }
}

const app = express();
const port = Number(process.env.PORT || 8787);

app.use(express.json({ limit: "12mb" }));
app.use(cors({
  origin: process.env.ALLOWED_ORIGIN || false,
  credentials: true
}));

const msal = new ConfidentialClientApplication({
  auth: {
    clientId: process.env.CLIENT_ID,
    authority: `https://login.microsoftonline.com/${process.env.TENANT_ID}`,
    clientSecret: process.env.CLIENT_SECRET
  }
});

async function getBusinessCentralToken() {
  const result = await msal.acquireTokenByClientCredential({
    scopes: ["https://api.businesscentral.dynamics.com/.default"]
  });

  if (!result?.accessToken) {
    throw new Error("Could not acquire Business Central access token.");
  }

  return result.accessToken;
}

function businessCentralBaseUrl() {
  const environment = encodeURIComponent(process.env.BC_ENVIRONMENT);
  return `https://api.businesscentral.dynamics.com/v2.0/${environment}/api/v2.0`;
}

async function bcFetch(path, options = {}) {
  const token = await getBusinessCentralToken();
  const response = await fetch(`${businessCentralBaseUrl()}${path}`, {
    ...options,
    headers: {
      "Authorization": `Bearer ${token}`,
      "Accept": "application/json",
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const error = new Error(`Business Central API returned ${response.status}`);
    error.payload = payload;
    throw error;
  }

  return payload;
}

/**
 * Beispiel: Auftrag suchen.
 *
 * Das genaue Mapping muss an eure Business-Central-Daten angepasst werden.
 * In manchen Installationen reicht die Standard-API `salesOrders`.
 * Für Lieferscheine, gebuchte Lieferungen, Chargen, Baustellenfelder oder Sonderfelder
 * ist oft eine eigene AL-API-Page besser.
 */
app.get("/api/orders", async (req, res, next) => {
  try {
    const number = String(req.query.number || "").trim();

    if (!number) {
      return res.status(400).json({ error: "Missing query parameter: number" });
    }

    const safeNumber = number.replace(/'/g, "''");
    const companyId = process.env.BC_COMPANY_ID;
    const filter = encodeURIComponent(`number eq '${safeNumber}'`);
    const path = `/companies(${companyId})/salesOrders?$filter=${filter}&$expand=salesOrderLines`;

    const data = await bcFetch(path);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

/**
 * Beispiel: Reklamation entgegennehmen.
 *
 * Produktiv würdet ihr hier:
 * 1. Benutzer prüfen.
 * 2. Payload validieren.
 * 3. Fotos separat speichern.
 * 4. Business-Central-Reklamationsobjekt oder Ticket erzeugen.
 * 5. Foto-Links als Anhänge/Referenzen speichern.
 */
app.post("/api/claims", async (req, res) => {
  const claim = req.body;

  if (!claim?.source?.orderNo || !claim?.problem?.category) {
    return res.status(400).json({ error: "Invalid claim payload." });
  }

  console.log("Received claim example:", {
    claimId: claim.claimId,
    orderNo: claim.source.orderNo,
    deliveryNoteNo: claim.source.deliveryNoteNo,
    category: claim.problem.category,
    photoCount: claim.photos?.length || 0
  });

  res.status(202).json({
    accepted: true,
    externalId: claim.claimId,
    message: "Example backend accepted the claim. Business Central writeback is not implemented in this template."
  });
});

app.post("/api/clean-description", (req, res) => {
  const text = String(req.body?.text || "").trim();

  if (!text) {
    return res.json({ cleanedText: "" });
  }

  // Platzhalter. Produktiv könnte hier ein freigegebener KI-Endpunkt genutzt werden.
  const cleanedText = text
    .replace(/\s+/g, " ")
    .replace(/\b(ähm|äh|also|halt|quasi)\b/gi, " ")
    .trim()
    .replace(/^./, (char) => char.toUpperCase());

  res.json({
    cleanedText: /[.!?]$/.test(cleanedText) ? cleanedText : `${cleanedText}.`
  });
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({
    error: "Internal server error",
    detail: process.env.NODE_ENV === "production" ? undefined : error.message,
    businessCentralPayload: process.env.NODE_ENV === "production" ? undefined : error.payload
  });
});

app.listen(port, () => {
  console.log(`Business Central proxy example listening on http://localhost:${port}`);
});

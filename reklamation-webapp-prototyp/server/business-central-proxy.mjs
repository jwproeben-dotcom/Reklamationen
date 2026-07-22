import "dotenv/config";
import express from "express";
import cors from "cors";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ConfidentialClientApplication } from "@azure/msal-node";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const MOCK_MODE = String(process.env.MOCK_MODE || "true").toLowerCase() === "true";
const DB_FILE = process.env.DB_FILE || path.join(__dirname, "claims-db.json");
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "http://localhost:8787";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: process.env.JSON_LIMIT || "18mb" }));
app.use(cors({ origin: ALLOWED_ORIGIN === "*" ? true : ALLOWED_ORIGIN.split(",").map((v) => v.trim()), credentials: false }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});

const msal = new ConfidentialClientApplication({
  auth: {
    clientId: process.env.CLIENT_ID || "missing-client-id",
    authority: `https://login.microsoftonline.com/${process.env.TENANT_ID || "common"}`,
    clientSecret: process.env.CLIENT_SECRET || "missing-secret"
  }
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true, mode: MOCK_MODE ? "mock" : "business-central", time: new Date().toISOString() });
});

app.get("/api/orders", async (req, res, next) => {
  try {
    const number = String(req.query.number || "").trim();
    if (!number) return res.status(400).json({ error: "number_required" });

    if (MOCK_MODE) {
      const { default: mock } = await import("../assets/mock-data-node.mjs").catch(() => ({ default: { orders: [] } }));
      const q = normalize(number);
      const orders = mock.orders.filter((order) => [order.orderNo, order.deliveryNoteNo, order.customerNo, order.customerName].map(normalize).some((v) => v.includes(q)));
      return res.json({ orders });
    }

    const orders = await findBusinessCentralOrders(number);
    res.json({ orders });
  } catch (error) {
    next(error);
  }
});

app.post("/api/claims", async (req, res, next) => {
  try {
    const claim = sanitizeClaim(req.body);
    const stored = await appendClaim(claim);

    let businessCentral = { status: "not_sent" };
    if (!MOCK_MODE && process.env.BC_RECLAMATION_API_PATH) {
      businessCentral = await postClaimToCustomBusinessCentralApi(claim);
    }

    res.status(201).json({ accepted: true, claimId: claim.claimId, storedId: stored.id, businessCentral });
  } catch (error) {
    next(error);
  }
});

app.post("/api/clean-description", (req, res) => {
  const text = String(req.body?.text || "").trim();
  if (!text) return res.json({ cleanedText: "" });
  const cleanedText = text
    .replace(/\b(ähm|äh|also|halt|quasi)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (char) => char.toUpperCase());
  res.json({ cleanedText: /[.!?]$/.test(cleanedText) ? cleanedText : `${cleanedText}.` });
});

app.use("/", express.static(path.join(__dirname, ".."), { extensions: ["html"] }));

app.use((error, req, res, next) => {
  console.error(error);
  const status = error.status || 500;
  res.status(status).json({
    error: error.code || "server_error",
    message: status >= 500 ? "Serverfehler" : error.message,
    detail: process.env.NODE_ENV === "production" ? undefined : error.message,
    businessCentralPayload: process.env.NODE_ENV === "production" ? undefined : error.payload
  });
});

app.listen(PORT, () => {
  console.log(`ReklaMobil backend listening on http://localhost:${PORT}`);
  console.log(`Mode: ${MOCK_MODE ? "mock" : "business-central"}`);
});

async function getBusinessCentralToken() {
  const result = await msal.acquireTokenByClientCredential({ scopes: ["https://api.businesscentral.dynamics.com/.default"] });
  if (!result?.accessToken) throw Object.assign(new Error("Business Central token missing"), { code: "bc_token_missing" });
  return result.accessToken;
}

function bcBaseUrl() {
  const env = encodeURIComponent(process.env.BC_ENVIRONMENT || "Production");
  return `https://api.businesscentral.dynamics.com/v2.0/${env}/api/v2.0`;
}

async function bcFetch(pathname, options = {}) {
  const token = await getBusinessCentralToken();
  const response = await fetch(`${bcBaseUrl()}${pathname}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const error = new Error(`Business Central API returned ${response.status}`);
    error.code = "bc_api_error";
    error.status = response.status >= 400 && response.status < 500 ? 502 : 500;
    error.payload = payload;
    throw error;
  }
  return payload;
}

async function findBusinessCentralOrders(number) {
  const companyId = process.env.BC_COMPANY_ID;
  if (!companyId) throw Object.assign(new Error("BC_COMPANY_ID missing"), { code: "bc_config_missing" });

  const safe = String(number).replace(/'/g, "''");
  const filter = encodeURIComponent(`number eq '${safe}' or externalDocumentNumber eq '${safe}'`);
  const path = `/companies(${companyId})/salesOrders?$filter=${filter}&$expand=salesOrderLines`;
  const data = await bcFetch(path);
  return (data.value || []).map(mapSalesOrder);
}

function mapSalesOrder(order) {
  const lines = order.salesOrderLines || [];
  return {
    id: order.id,
    orderNo: order.number,
    deliveryNoteNo: order.externalDocumentNumber || "",
    date: order.orderDate || order.documentDate || "",
    customerNo: order.customerNumber || "",
    customerName: order.customerName || "",
    project: order.externalDocumentNumber || "",
    address: [order.shipToAddressLine1, order.shipToPostCode, order.shipToCity].filter(Boolean).join(", "),
    contact: order.contact || "",
    items: lines.map((line) => ({
      id: line.id,
      itemNo: line.itemId || line.lineObjectNumber || line.number || "",
      description: line.description || "",
      quantity: line.quantity ? `${line.quantity} ${line.unitOfMeasureCode || ""}`.trim() : "",
      batch: "",
      batches: [],
      dimensions: ""
    }))
  };
}

async function postClaimToCustomBusinessCentralApi(claim) {
  const customPath = process.env.BC_RECLAMATION_API_PATH;
  const payload = {
    externalClaimId: claim.claimId,
    createdAt: claim.createdAt,
    orderNo: claim.source.orderNo,
    deliveryNoteNo: claim.source.deliveryNoteNo,
    customerNo: claim.customer.customerNo,
    itemNo: claim.product.itemNo,
    productionBatch: claim.product.batch,
    productionBatchSource: claim.product.batchSource,
    category: claim.problem.category,
    categoryLabel: claim.problem.categoryLabel,
    description: claim.problem.description,
    photoCount: claim.photos.length,
    rawJson: JSON.stringify({ ...claim, photos: claim.photos.map((p) => ({ ...p, dataUrl: "[stored outside BC]" })) })
  };
  const result = await bcFetch(customPath, { method: "POST", body: JSON.stringify(payload) });
  return { status: "sent", result };
}

function sanitizeClaim(body) {
  if (!body || typeof body !== "object") throw Object.assign(new Error("Invalid JSON body"), { status: 400, code: "invalid_body" });
  const required = [body.claimId, body.source?.orderNo, body.customer?.customerNo, body.product?.itemNo, body.product?.batch, body.problem?.category, body.problem?.description];
  if (required.some((value) => !String(value || "").trim())) {
    throw Object.assign(new Error("Pflichtfelder fehlen"), { status: 400, code: "claim_required_fields_missing" });
  }
  const photos = Array.isArray(body.photos) ? body.photos.slice(0, 8) : [];
  return {
    claimId: String(body.claimId).slice(0, 60),
    createdAt: body.createdAt || new Date().toISOString(),
    createdBy: String(body.createdBy || "Außendienst").slice(0, 120),
    status: "received-by-backend",
    source: body.source,
    customer: body.customer,
    product: body.product,
    problem: {
      category: String(body.problem.category).slice(0, 60),
      categoryLabel: String(body.problem.categoryLabel || body.problem.category).slice(0, 120),
      description: String(body.problem.description).slice(0, 1200)
    },
    photos: photos.map((photo) => ({
      id: String(photo.id || "").slice(0, 80),
      name: String(photo.name || "foto.jpg").slice(0, 180),
      type: String(photo.type || "image/jpeg").slice(0, 50),
      originalSize: Number(photo.originalSize || 0),
      dataUrl: String(photo.dataUrl || "").startsWith("data:image/") ? String(photo.dataUrl) : ""
    })),
    appVersion: String(body.appVersion || "unknown").slice(0, 40)
  };
}

async function appendClaim(claim) {
  await fs.mkdir(path.dirname(DB_FILE), { recursive: true });
  let db = { claims: [] };
  try { db = JSON.parse(await fs.readFile(DB_FILE, "utf8")); } catch {}
  const record = { id: `local-${Date.now()}`, receivedAt: new Date().toISOString(), claim };
  db.claims.unshift(record);
  db.claims = db.claims.slice(0, 500);
  await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2));
  return record;
}

function normalize(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, "").replace(/–/g, "-");
}

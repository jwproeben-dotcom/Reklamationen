(() => {
  "use strict";

  const CONFIG = window.CLAIM_APP_CONFIG || {};
  const DATA = window.REKLA_MOCK_DATA || { orders: [] };

  const PROBLEM_CATEGORIES = [
    {
      value: "farbabweichung",
      label: "Farbabweichung",
      helper: "Farbe, Charge oder Oberfläche weicht sichtbar ab."
    },
    {
      value: "krakelein",
      label: "Krakelein",
      helper: "Feine Rissbildung oder Glasur-/Oberflächenrisse."
    },
    {
      value: "fehlverladung",
      label: "Fehlverladung",
      helper: "Falsche Ware, falsche Menge oder falscher Artikel geliefert."
    },
    {
      value: "masshaltigkeit",
      label: "Maßhaltigkeit",
      helper: "Maße, Stärke, Geradheit oder Ebenheit passen nicht."
    },
    {
      value: "kantenabplatzer",
      label: "Kantenabplatzer",
      helper: "Beschädigte Kanten, Ecken oder sichtbare Abplatzungen."
    },
    {
      value: "sonstiges",
      label: "Sonstiges",
      helper: "Keines der Fehlerbilder passt eindeutig."
    }
  ];

  const STEPS = [
    { id: "lookup", label: "Nummer" },
    { id: "product", label: "Produkt" },
    { id: "batch", label: "Charge" },
    { id: "description", label: "Text" },
    { id: "photos", label: "Fotos" },
    { id: "category", label: "Fehler" },
    { id: "done", label: "Fertig" }
  ];

  const state = {
    step: "lookup",
    query: "",
    results: [],
    selectedOrder: null,
    selectedItem: null,
    selectedBatch: "",
    batchSource: "",
    description: "",
    category: "",
    photos: [],
    submittedClaim: null
  };

  const screen = document.getElementById("screen");
  const stepperList = document.getElementById("stepperList");
  const toast = document.getElementById("toast");
  const modePill = document.getElementById("modePill");

  let toastTimer = null;
  let recognition = null;
  let recognitionBaseText = "";

  function init() {
    modePill.textContent = CONFIG.mode === "api" ? "API-Modus" : "Demo-Modus";
    modePill.title = CONFIG.mode === "api"
      ? "Die App erwartet eine Backend-Schnittstelle."
      : "Die App nutzt lokale Beispieldaten.";
    render();
    registerServiceWorker();
  }

  function render(options = {}) {
    // Mobile browsers can jump to the top when a screen is rebuilt with innerHTML.
    // Preserve the exact viewport position for every render. Step changes therefore
    // never move the user unless they scroll themselves.
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    renderStepper();
    switch (state.step) {
      case "lookup":
        renderLookup();
        break;
      case "product":
        renderProductSelection();
        break;
      case "batch":
        renderBatchSelection();
        break;
      case "description":
        renderDescription();
        break;
      case "photos":
        renderPhotos();
        break;
      case "category":
        renderCategory();
        break;
      case "done":
        renderDone();
        break;
      default:
        state.step = "lookup";
        renderLookup();
    }
    window.requestAnimationFrame(() => {
      window.scrollTo({ left: scrollX, top: scrollY, behavior: "auto" });
    });
  }

  function renderStepper() {
    const activeIndex = STEPS.findIndex((step) => step.id === state.step);
    stepperList.innerHTML = STEPS.map((step, index) => {
      const className = index < activeIndex ? "is-done" : index === activeIndex ? "is-active" : "";
      return `<li class="${className}" aria-current="${index === activeIndex ? "step" : "false"}">${index + 1}. ${escapeHtml(step.label)}</li>`;
    }).join("");
  }

  function renderLookup() {
    screen.innerHTML = `
      <div class="screen-header">
        <div class="screen-title">
          <h2>Auftrag finden</h2>
          <p>Auftragsnummer oder Lieferscheinnummer eingeben. Danach wird der Auftrag eindeutig ausgewählt.</p>
        </div>
      </div>

      <form class="form-grid" id="lookupForm" autocomplete="off">
        <div class="field">
          <label for="lookupInput">Auftrags- oder Lieferscheinnummer</label>
          <div class="input-row">
            <input id="lookupInput" type="search" inputmode="search" placeholder="z. B. RA-10042 oder LS-2026-0412" value="${escapeHtml(state.query)}" />
            <button class="primary-btn" type="submit">Suchen</button>
          </div>
          <span class="field-hint">Demo-Nummern: RA-10042, LS-2026-0520, RA-10110.</span>
        </div>
      </form>

      <div class="demo-chips" aria-label="Demo-Aufträge">
        ${DATA.orders.map((order) => `<button class="demo-chip" type="button" data-demo="${escapeHtml(order.deliveryNoteNo)}">${escapeHtml(order.deliveryNoteNo)}</button>`).join("")}
      </div>

      <div id="lookupResults" class="card-list">${renderLookupResults()}</div>
    `;

    const form = screen.querySelector("#lookupForm");
    const input = screen.querySelector("#lookupInput");
    const chips = screen.querySelectorAll("[data-demo]");

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      state.query = input.value.trim();
      await performLookup(state.query);
    });

    input.addEventListener("input", () => {
      state.query = input.value;
    });

    chips.forEach((chip) => {
      chip.addEventListener("click", () => {
        state.query = chip.dataset.demo;
        input.value = state.query;
        performLookup(state.query);
      });
    });

    bindResultCards();
  }

  async function performLookup(rawQuery) {
    const query = normalize(rawQuery);
    if (!query) {
      notify("Bitte zuerst eine Auftrags- oder Lieferscheinnummer eingeben.");
      return;
    }

    const resultContainer = document.getElementById("lookupResults");
    resultContainer.innerHTML = `<div class="info-box">Auftrag wird gesucht ...</div>`;

    try {
      if (CONFIG.mode === "api" && CONFIG.apiBaseUrl) {
        const response = await fetch(`${CONFIG.apiBaseUrl.replace(/\/$/, "")}/orders?number=${encodeURIComponent(rawQuery.trim())}`);
        if (!response.ok) {
          throw new Error(`API returned ${response.status}`);
        }
        const payload = await response.json();
        state.results = (payload.orders || []).map(mapApiOrder);
      } else {
        state.results = DATA.orders.filter((order) => {
          const haystack = [
            order.orderNo,
            order.deliveryNoteNo,
            order.customerNo,
            order.customerName
          ].map(normalize);
          return haystack.some((value) => value.includes(query));
        });
      }

      resultContainer.innerHTML = renderLookupResults();
      bindResultCards();

      if (state.results.length === 0) {
        notify(CONFIG.mode === "api" ? "Kein Auftrag gefunden." : "Kein Demo-Auftrag gefunden. Probiere eine der Demo-Nummern.");
      } else if (state.results.length === 1) {
        notify("Ein Auftrag gefunden.");
      } else {
        notify(`${state.results.length} passende Aufträge gefunden.`);
      }
    } catch (error) {
      console.error(error);
      resultContainer.innerHTML = `<div class="error-box">Die Suche konnte nicht ausgeführt werden. Prüfe Backend/API-Konfiguration.</div>`;
      notify("Suche fehlgeschlagen.");
    }
  }

  function mapApiOrder(order) {
    return {
      id: order.id || order.systemId || order.orderNo || crypto.randomUUID?.() || String(Date.now()),
      orderNo: order.orderNo || order.number || "—",
      deliveryNoteNo: order.deliveryNoteNo || order.shipmentNo || "—",
      date: order.date || order.orderDate || "",
      customerNo: order.customerNo || order.sellToCustomerNo || "—",
      customerName: order.customerName || order.sellToCustomerName || "Unbekannter Kunde",
      project: order.project || order.externalDocumentNo || "",
      address: order.address || [order.shipToAddressLine1, order.shipToPostCode, order.shipToCity].filter(Boolean).join(", "),
      contact: order.contact || order.contactName || "",
      items: (order.items || order.lines || []).map((item, index) => ({
        id: item.id || item.lineId || `${order.id || order.orderNo}-${index}`,
        itemNo: item.itemNo || item.number || "—",
        description: item.description || "Ohne Beschreibung",
        quantity: item.quantity || item.quantityText || "",
        batch: item.batch || item.lotNo || "",
        batches: (item.batches || item.productionBatches || item.lotNos || [item.batch || item.lotNo]).filter(Boolean).slice(0, 3),
        dimensions: item.dimensions || ""
      }))
    };
  }

  function renderLookupResults() {
    if (!state.query.trim()) {
      return `
        <div class="info-box">
          Die Suche ist absichtlich simpel gehalten: Der Außendienst gibt nur die Nummer ein und wählt den gefundenen Auftrag aus.
        </div>
      `;
    }

    if (state.results.length === 0) {
      return `
        <div class="warning-box">
          Keine passenden Demo-Daten gefunden. In der echten Version würde hier Business Central/Navision abgefragt.
        </div>
      `;
    }

    return state.results.map((order) => `
      <button class="result-card" type="button" data-order-id="${escapeHtml(order.id)}">
        <div class="card-topline">
          <span class="tag">Auftrag ${escapeHtml(order.orderNo)}</span>
          <span class="tag">Lieferschein ${escapeHtml(order.deliveryNoteNo)}</span>
        </div>
        <h3>${escapeHtml(order.customerName)}</h3>
        <div class="meta-grid">
          <div><strong>Projekt:</strong> ${escapeHtml(order.project)}</div>
          <div><strong>Adresse:</strong> ${escapeHtml(order.address)}</div>
          <div><strong>Kundennr.:</strong> ${escapeHtml(order.customerNo)}</div>
          <div><strong>Positionen:</strong> ${order.items.length}</div>
        </div>
      </button>
    `).join("");
  }

  function bindResultCards() {
    screen.querySelectorAll("[data-order-id]").forEach((card) => {
      card.addEventListener("click", () => {
        const order = DATA.orders.find((entry) => entry.id === card.dataset.orderId);
        if (!order) {
          notify("Auftrag konnte nicht geladen werden.");
          return;
        }
        state.selectedOrder = order;
        state.selectedItem = null;
        state.selectedBatch = "";
        state.batchSource = "";
        state.step = "product";
        render({ scrollToTop: true });
      });
    });
  }

  function renderProductSelection() {
    ensureOrderOrReset();

    const order = state.selectedOrder;
    screen.innerHTML = `
      <div class="screen-header">
        <div class="screen-title">
          <h2>Produkt auswählen</h2>
          <p>Der Auftrag ist gefunden. Zuerst die betroffene Position auswählen. Die zugehörigen Produktionschargen erscheinen ausschließlich im nächsten Schritt.</p>
        </div>
        <button class="ghost-btn" type="button" id="backToLookup">Zurück</button>
      </div>

      ${renderCustomerBanner(order)}

      <div class="card-list">
        ${order.items.map((item) => `
          <button class="product-card" type="button" data-item-id="${escapeHtml(item.id)}">
            <div class="card-topline">
              <span class="tag">${escapeHtml(item.itemNo)}</span>
              <span class="tag">${escapeHtml(item.quantity)}</span>
            </div>
            <h3>${escapeHtml(item.description)}</h3>
            <div class="meta-grid">
              <div><strong>Maße:</strong> ${escapeHtml(item.dimensions)}</div>
              <div><strong>Menge:</strong> ${escapeHtml(item.quantity)}</div>
            </div>
          </button>
        `).join("")}
      </div>
    `;

    screen.querySelector("#backToLookup").addEventListener("click", () => {
      state.step = "lookup";
      render({ scrollToTop: true });
    });

    screen.querySelectorAll("[data-item-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = order.items.find((entry) => entry.id === button.dataset.itemId);
        if (!item) {
          notify("Position konnte nicht geladen werden.");
          return;
        }
        state.selectedItem = item;
        state.selectedBatch = "";
        state.batchSource = "";
        state.step = "batch";
        render({ scrollToTop: true });
      });
    });
  }

  function renderBatchSelection() {
    ensureOrderAndItemOrReset();

    const item = state.selectedItem;
    const batches = Array.from(new Set((item.batches || [item.batch]).filter((value) => value && value !== "—"))).slice(0, 3);
    const customSelected = state.batchSource === "manual";

    screen.innerHTML = `
      <div class="screen-header">
        <div class="screen-title">
          <h2>Produktionscharge auswählen</h2>
          <p>Für das zuvor ausgewählte Produkt werden hier maximal drei zugeordnete Chargen angezeigt. Alternativ kann die Charge vom Palettenetikett manuell eingetragen werden.</p>
        </div>
      </div>

      ${renderCustomerBanner(state.selectedOrder)}
      ${renderSelectedProductBanner(item, false)}

      <form class="form-grid" id="batchForm" autocomplete="off">
        <div class="field">
          <label for="batchSelect">Produktionscharge</label>
          <select id="batchSelect" required>
            <option value="">Bitte auswählen</option>
            ${batches.map((batch) => `<option value="${escapeHtml(batch)}" ${state.batchSource === "bc" && state.selectedBatch === batch ? "selected" : ""}>${escapeHtml(batch)}</option>`).join("")}
            <option value="__manual__" ${customSelected ? "selected" : ""}>Nicht aufgeführt – selbst eintragen</option>
          </select>
          <span class="field-hint">Maximal drei zugeordnete Chargen werden aus Business Central angezeigt.</span>
        </div>

        <div class="field ${customSelected ? "" : "is-hidden"}" id="manualBatchField">
          <label for="manualBatchInput">Charge vom Palettenetikett</label>
          <input id="manualBatchInput" type="text" maxlength="40" placeholder="z. B. HDW 3" value="${customSelected ? escapeHtml(state.selectedBatch) : ""}" autocapitalize="characters" />
          <span class="field-hint">Bitte die Bezeichnung exakt vom Etikett übernehmen.</span>
        </div>

        ${batches.length === 0 ? `<div class="warning-box">Für diese Position ist keine Charge hinterlegt. Bitte die Charge vom Palettenetikett manuell eintragen.</div>` : ""}

        <div class="button-row">
          <button class="ghost-btn" type="button" id="backToProduct">Zurück</button>
          <button class="primary-btn" type="submit">Weiter zur Beschreibung</button>
        </div>
      </form>
    `;

    const form = screen.querySelector("#batchForm");
    const select = screen.querySelector("#batchSelect");
    const manualField = screen.querySelector("#manualBatchField");
    const manualInput = screen.querySelector("#manualBatchInput");

    if (batches.length === 0 && !state.batchSource) {
      select.value = "__manual__";
      state.batchSource = "manual";
      manualField.classList.remove("is-hidden");
    }

    select.addEventListener("change", () => {
      const manual = select.value === "__manual__";
      manualField.classList.toggle("is-hidden", !manual);
      if (manual) {
        state.batchSource = "manual";
        state.selectedBatch = manualInput.value.trim();
        window.requestAnimationFrame(() => manualInput.focus({ preventScroll: true }));
      } else {
        state.batchSource = select.value ? "bc" : "";
        state.selectedBatch = select.value;
      }
    });

    manualInput.addEventListener("input", () => {
      state.selectedBatch = manualInput.value;
      state.batchSource = "manual";
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const isManual = select.value === "__manual__";
      const value = (isManual ? manualInput.value : select.value).trim();
      if (!value) {
        notify("Bitte eine Produktionscharge auswählen oder eintragen.");
        (isManual ? manualInput : select).focus({ preventScroll: true });
        return;
      }
      state.selectedBatch = value;
      state.batchSource = isManual ? "manual" : "bc";
      state.step = "description";
      render({ scrollToTop: true });
    });

    screen.querySelector("#backToProduct").addEventListener("click", () => {
      state.step = "product";
      render({ scrollToTop: true });
    });
  }

  function renderDescription() {
    ensureOrderAndItemOrReset();

    const supported = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    screen.innerHTML = `
      <div class="screen-header">
        <div class="screen-title">
          <h2>Problem beschreiben</h2>
          <p>Kurzer, sachlicher Text: Was ist falsch, wo ist es sichtbar, seit wann?</p>
        </div>
      </div>

      ${renderCustomerBanner(state.selectedOrder)}
      ${renderSelectedProductBanner(state.selectedItem)}

      <div class="dictation-panel">
        <div class="field">
          <label for="descriptionInput">Beschreibung des Problems</label>
          <textarea id="descriptionInput" maxlength="900" placeholder="Beispiel: An mehreren Platten sind an den Kanten sichtbare Abplatzer. Ware wurde beim Öffnen der Palette geprüft.">${escapeHtml(state.description)}</textarea>
          <span class="field-hint"><span id="charCount">${state.description.length}</span>/900 Zeichen. Für Spracheingabe kann auch die Diktierfunktion der iPhone-Tastatur genutzt werden.</span>
        </div>

        <div class="dictation-controls">
          <button class="secondary-btn mic-btn" id="micButton" type="button" ${supported ? "" : "disabled"}>🎙️ Spracheingabe starten</button>
          <button class="secondary-btn" id="cleanButton" type="button">Text lesbar machen</button>
          <button class="ghost-btn" id="exampleButton" type="button">Beispiel einsetzen</button>
        </div>

        <div class="${supported ? "info-box" : "warning-box"}" id="speechStatus">
          ${supported
            ? "Spracheingabe ist in diesem Browser verfügbar. Der Browser fragt vor Nutzung nach Mikrofonzugriff."
            : "Direkte Browser-Spracheingabe wird hier nicht unterstützt. Nutze die Diktierfunktion der mobilen Tastatur oder tippe den Text ein."}
        </div>
      </div>

      <div class="button-row">
        <button class="ghost-btn" type="button" id="backToBatch">Zurück</button>
        <button class="primary-btn" type="button" id="toPhotos">Weiter zu Fotos</button>
      </div>
    `;

    const textarea = screen.querySelector("#descriptionInput");
    const charCount = screen.querySelector("#charCount");
    const status = screen.querySelector("#speechStatus");
    const micButton = screen.querySelector("#micButton");

    textarea.addEventListener("input", () => {
      state.description = textarea.value;
      charCount.textContent = String(state.description.length);
    });

    screen.querySelector("#cleanButton").addEventListener("click", async () => {
      const cleaned = await cleanDescription(textarea.value);
      textarea.value = cleaned;
      state.description = cleaned;
      charCount.textContent = String(cleaned.length);
      notify("Text wurde geglättet.");
    });

    screen.querySelector("#exampleButton").addEventListener("click", () => {
      const example = "An mehreren Platten sind nach dem Öffnen der Palette sichtbare Kantenabplatzer erkennbar. Die betroffenen Kartons wurden separiert und fotografiert.";
      textarea.value = example;
      state.description = example;
      charCount.textContent = String(example.length);
    });

    micButton.addEventListener("click", () => {
      if (recognition) {
        stopDictation();
        return;
      }
      startDictation({ textarea, status, micButton, charCount });
    });

    screen.querySelector("#backToBatch").addEventListener("click", () => {
      stopDictation();
      state.step = "batch";
      render({ scrollToTop: true });
    });

    screen.querySelector("#toPhotos").addEventListener("click", () => {
      stopDictation();
      state.description = textarea.value.trim();
      if (state.description.length < 12) {
        notify("Bitte eine kurze Problembeschreibung eintragen.");
        return;
      }
      state.step = "photos";
      render({ scrollToTop: true });
    });
  }

  function startDictation({ textarea, status, micButton, charCount }) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      notify("Spracheingabe ist in diesem Browser nicht verfügbar.");
      return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = "de-DE";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognitionBaseText = textarea.value.trim();

    recognition.onstart = () => {
      micButton.textContent = "Aufnahme stoppen";
      micButton.classList.add("is-recording");
      status.className = "warning-box";
      status.textContent = "Ich höre zu. Bitte kurz und deutlich diktieren.";
    };

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0]?.transcript || "")
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      const combined = [recognitionBaseText, transcript].filter(Boolean).join(" ").trim();
      textarea.value = combined;
      state.description = combined;
      charCount.textContent = String(combined.length);
    };

    recognition.onerror = (event) => {
      status.className = "error-box";
      status.textContent = `Spracheingabe wurde beendet: ${event.error || "unbekannter Fehler"}.`;
    };

    recognition.onend = () => {
      recognition = null;
      micButton.textContent = "🎙️ Spracheingabe starten";
      micButton.classList.remove("is-recording");
      if (!status.classList.contains("error-box")) {
        status.className = "success-box";
        status.textContent = "Spracheingabe beendet. Du kannst den Text jetzt prüfen oder glätten lassen.";
      }
    };

    try {
      recognition.start();
    } catch (error) {
      recognition = null;
      status.className = "error-box";
      status.textContent = "Spracheingabe konnte nicht gestartet werden. Bitte erneut versuchen.";
    }
  }

  function stopDictation() {
    if (recognition) {
      try {
        recognition.stop();
      } catch (error) {
        // Ignored on purpose: browsers can throw when recognition is already stopping.
      }
      recognition = null;
    }
  }

  async function cleanDescription(rawText) {
    const text = rawText.trim();
    if (!text) {
      return "";
    }

    if (CONFIG.aiCleanupEndpoint) {
      try {
        const response = await fetch(CONFIG.aiCleanupEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, language: "de-DE" })
        });

        if (response.ok) {
          const payload = await response.json();
          if (payload.cleanedText) {
            return payload.cleanedText.trim();
          }
        }
      } catch (error) {
        console.warn("AI cleanup endpoint failed, falling back to local cleanup.", error);
      }
    }

    return localTextCleanup(text);
  }

  function localTextCleanup(rawText) {
    let text = rawText
      .replace(/\b(ähm|äh|also|halt|quasi)\b/gi, " ")
      .replace(/\bfarbe abweichung\b/gi, "Farbabweichung")
      .replace(/\bmaß haltigkeit\b/gi, "Maßhaltigkeit")
      .replace(/\bmasshaltigkeit\b/gi, "Maßhaltigkeit")
      .replace(/\bkrakelee\b/gi, "Krakelein")
      .replace(/\bkanten abplatzer\b/gi, "Kantenabplatzer")
      .replace(/\s+/g, " ")
      .trim();

    if (!text) {
      return "";
    }

    text = text
      .split(/(?<=[.!?])\s+/)
      .map((sentence) => {
        const trimmed = sentence.trim();
        return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : "";
      })
      .filter(Boolean)
      .join(" ");

    if (!/[.!?]$/.test(text)) {
      text += ".";
    }

    return text;
  }

  function renderPhotos() {
    ensureOrderAndItemOrReset();

    screen.innerHTML = `
      <div class="screen-header">
        <div class="screen-title">
          <h2>Fotos hinzufügen</h2>
          <p>Baustelle, Palette, Etikett, Charge und Fehlerbild fotografieren. Fotos sind optional, aber empfohlen.</p>
        </div>
      </div>

      ${renderSelectedProductBanner(state.selectedItem)}

      <label class="photo-drop" for="photoInput">
        <strong>📷 Foto aufnehmen oder auswählen</strong>
        <span class="small-muted">Auf dem iPhone öffnet sich je nach Browser die Kamera oder Mediathek.</span>
        <input id="photoInput" type="file" accept="image/*" capture="environment" multiple />
      </label>

      <div id="photoInfo" class="${state.photos.length ? "success-box" : "info-box"}">
        ${state.photos.length ? `${state.photos.length} Foto(s) hinzugefügt.` : "Noch keine Fotos hinzugefügt."}
      </div>

      <div class="photo-grid" id="photoGrid">
        ${renderPhotoTiles()}
      </div>

      <div class="button-row">
        <button class="ghost-btn" type="button" id="backToDescription">Zurück</button>
        <button class="primary-btn" type="button" id="toCategory">Weiter zum Fehlerbild</button>
      </div>
    `;

    screen.querySelector("#photoInput").addEventListener("change", async (event) => {
      const files = Array.from(event.target.files || []);
      if (!files.length) {
        return;
      }

      notify("Fotos werden vorbereitet.");
      for (const file of files) {
        if (!file.type.startsWith("image/")) {
          notify(`Datei übersprungen: ${file.name}`);
          continue;
        }

        try {
          const photo = await resizeImage(file);
          state.photos.push(photo);
        } catch (error) {
          console.error(error);
          notify(`Foto konnte nicht gelesen werden: ${file.name}`);
        }
      }
      renderPhotos();
    });

    bindPhotoRemoveButtons();

    screen.querySelector("#backToDescription").addEventListener("click", () => {
      state.step = "description";
      render({ scrollToTop: true });
    });

    screen.querySelector("#toCategory").addEventListener("click", () => {
      state.step = "category";
      render({ scrollToTop: true });
    });
  }

  function renderPhotoTiles() {
    if (!state.photos.length) {
      return "";
    }

    return state.photos.map((photo) => `
      <div class="photo-tile">
        <img src="${photo.dataUrl}" alt="Reklamationsfoto ${escapeHtml(photo.name)}" />
        <button type="button" data-remove-photo="${escapeHtml(photo.id)}" aria-label="Foto entfernen">×</button>
        <span title="${escapeHtml(photo.name)}">${escapeHtml(photo.name)}</span>
      </div>
    `).join("");
  }

  function bindPhotoRemoveButtons() {
    screen.querySelectorAll("[data-remove-photo]").forEach((button) => {
      button.addEventListener("click", () => {
        state.photos = state.photos.filter((photo) => photo.id !== button.dataset.removePhoto);
        renderPhotos();
      });
    });
  }

  function resizeImage(file, maxSize = 1600, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onerror = () => reject(new Error("Datei konnte nicht gelesen werden."));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error("Bild konnte nicht geladen werden."));
        image.onload = () => {
          const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
          const width = Math.max(1, Math.round(image.width * scale));
          const height = Math.max(1, Math.round(image.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext("2d");
          context.drawImage(image, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", quality);

          resolve({
            id: crypto.randomUUID ? crypto.randomUUID() : `photo-${Date.now()}-${Math.random()}`,
            name: file.name || "foto.jpg",
            originalType: file.type,
            type: "image/jpeg",
            originalSize: file.size,
            dataUrl
          });
        };
        image.src = reader.result;
      };

      reader.readAsDataURL(file);
    });
  }

  function renderCategory() {
    ensureOrderAndItemOrReset();

    screen.innerHTML = `
      <div class="screen-header">
        <div class="screen-title">
          <h2>Fehlerbild auswählen</h2>
          <p>Für spätere Auswertungen wird zusätzlich zur Beschreibung ein klares Fehlerbild gespeichert.</p>
        </div>
      </div>

      <div class="field">
        <label for="categorySelect">Fehlerbild</label>
        <select id="categorySelect">
          <option value="">Bitte auswählen</option>
          ${PROBLEM_CATEGORIES.map((category) => `
            <option value="${category.value}" ${state.category === category.value ? "selected" : ""}>${escapeHtml(category.label)}</option>
          `).join("")}
        </select>
      </div>

      <div class="category-grid" id="categoryGrid">
        ${PROBLEM_CATEGORIES.map((category) => `
          <button type="button" class="category-option ${state.category === category.value ? "is-selected" : ""}" data-category="${category.value}">
            <strong>${escapeHtml(category.label)}</strong>
            <span>${escapeHtml(category.helper)}</span>
          </button>
        `).join("")}
      </div>

      <h3>Zusammenfassung</h3>
      ${renderSummaryBox()}

      <div class="button-row">
        <button class="ghost-btn" type="button" id="backToPhotos">Zurück</button>
        <button class="primary-btn" type="button" id="submitClaim">Reklamation absenden</button>
      </div>

      <div class="warning-box">
        Demo-Hinweis: In dieser statischen Version wird die Reklamation nicht an Business Central gesendet,
        sondern lokal im Browser gespeichert und als JSON exportierbar gemacht.
      </div>
    `;

    const select = screen.querySelector("#categorySelect");
    select.addEventListener("change", () => {
      state.category = select.value;
      renderCategory();
    });

    screen.querySelectorAll("[data-category]").forEach((button) => {
      button.addEventListener("click", () => {
        state.category = button.dataset.category;
        renderCategory();
      });
    });

    screen.querySelector("#backToPhotos").addEventListener("click", () => {
      state.step = "photos";
      render({ scrollToTop: true });
    });

    screen.querySelector("#submitClaim").addEventListener("click", async () => {
      if (!state.category) {
        notify("Bitte ein Fehlerbild auswählen.");
        return;
      }

      const button = screen.querySelector("#submitClaim");
      button.disabled = true;
      button.textContent = "Wird gespeichert …";

      try {
        const claim = buildClaim();
        const submitResult = await submitClaim(claim);
        state.submittedClaim = {
          ...claim,
          submitResult
        };
        state.step = "done";
        render({ scrollToTop: true });
      } catch (error) {
        button.disabled = false;
        button.textContent = "Reklamation absenden";
        notify("Reklamation konnte nicht gespeichert werden.");
        console.error(error);
      }
    });
  }

  function renderSummaryBox() {
    const order = state.selectedOrder;
    const item = state.selectedItem;
    const category = getCategoryLabel(state.category) || "Noch nicht ausgewählt";

    return `
      <dl class="summary-box summary-grid">
        <div class="summary-row">
          <dt>Kunde</dt>
          <dd>${escapeHtml(order.customerName)} · ${escapeHtml(order.customerNo)}</dd>
        </div>
        <div class="summary-row">
          <dt>Beleg</dt>
          <dd>Auftrag ${escapeHtml(order.orderNo)} · Lieferschein ${escapeHtml(order.deliveryNoteNo)}</dd>
        </div>
        <div class="summary-row">
          <dt>Produkt</dt>
          <dd>${escapeHtml(item.itemNo)} · ${escapeHtml(item.description)}</dd>
        </div>
        <div class="summary-row">
          <dt>Produktionscharge</dt>
          <dd>${escapeHtml(state.selectedBatch)}${state.batchSource === "manual" ? " · manuell erfasst" : ""}</dd>
        </div>
        <div class="summary-row">
          <dt>Beschreibung</dt>
          <dd>${escapeHtml(state.description)}</dd>
        </div>
        <div class="summary-row">
          <dt>Fotos</dt>
          <dd>${state.photos.length} Foto(s)</dd>
        </div>
        <div class="summary-row">
          <dt>Fehlerbild</dt>
          <dd>${escapeHtml(category)}</dd>
        </div>
      </dl>
    `;
  }

  function buildClaim() {
    const createdAt = new Date();
    const order = state.selectedOrder;
    const item = state.selectedItem;

    return {
      claimId: createClaimId(createdAt),
      createdAt: createdAt.toISOString(),
      createdBy: "Außendienst Demo",
      status: CONFIG.mode === "api" ? "submitted-to-api" : "local-demo",
      source: {
        orderNo: order.orderNo,
        deliveryNoteNo: order.deliveryNoteNo,
        orderDate: order.date
      },
      customer: {
        customerNo: order.customerNo,
        customerName: order.customerName,
        project: order.project,
        address: order.address,
        contact: order.contact
      },
      product: {
        itemNo: item.itemNo,
        description: item.description,
        quantity: item.quantity,
        batch: state.selectedBatch,
        batchSource: state.batchSource,
        bcAssignedBatches: (item.batches || [item.batch]).filter(Boolean).slice(0, 3),
        dimensions: item.dimensions
      },
      problem: {
        category: state.category,
        categoryLabel: getCategoryLabel(state.category),
        description: state.description.trim()
      },
      photos: state.photos.map((photo) => ({
        id: photo.id,
        name: photo.name,
        type: photo.type,
        originalSize: photo.originalSize,
        dataUrl: photo.dataUrl
      })),
      appVersion: "1.2.0-product-specific-batch-scroll-fix"
    };
  }

  async function submitClaim(claim) {
    if (CONFIG.mode === "api" && CONFIG.apiBaseUrl) {
      const response = await fetch(`${CONFIG.apiBaseUrl.replace(/\/$/, "")}/claims`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(claim)
      });

      if (!response.ok) {
        throw new Error(`API returned ${response.status}`);
      }

      return {
        mode: "api",
        response: await response.json()
      };
    }

    const stored = JSON.parse(localStorage.getItem("reklamationen") || "[]");
    stored.unshift(claim);

    try {
      localStorage.setItem("reklamationen", JSON.stringify(stored.slice(0, 20)));
    } catch (error) {
      const slimClaim = {
        ...claim,
        photos: claim.photos.map((photo) => ({
          id: photo.id,
          name: photo.name,
          type: photo.type,
          originalSize: photo.originalSize,
          dataUrl: "[Foto wegen Speicherlimit nicht lokal gespeichert]"
        }))
      };
      localStorage.setItem("reklamationen", JSON.stringify([slimClaim, ...stored].slice(0, 20)));
    }

    return {
      mode: "localStorage",
      message: "Demo-Reklamation lokal gespeichert."
    };
  }

  function renderDone() {
    if (!state.submittedClaim) {
      state.step = "lookup";
      render({ scrollToTop: true });
      return;
    }

    const claim = state.submittedClaim;
    const recentCount = JSON.parse(localStorage.getItem("reklamationen") || "[]").length;

    screen.innerHTML = `
      <div class="final-hero">
        <div class="checkmark">✓</div>
        <p class="eyebrow" style="color: var(--wine-700);">Gespeichert</p>
        <h2>Reklamation ${escapeHtml(claim.claimId)} ist erfasst.</h2>
        <p class="small-muted">
          In der Demo wurde der Vorgang lokal im Browser gespeichert. In der echten Version würde hier die Übergabe an Business Central oder eine Zwischendatenbank erfolgen.
        </p>
      </div>

      ${renderSubmittedSummary(claim)}

      <div class="button-row">
        <button class="primary-btn" type="button" id="downloadJson">JSON herunterladen</button>
        <button class="secondary-btn" type="button" id="newClaim">Neue Reklamation</button>
        <button class="ghost-btn" type="button" id="showRecent">Lokale Vorgänge (${recentCount})</button>
      </div>

      <div id="recentClaims"></div>
    `;

    screen.querySelector("#downloadJson").addEventListener("click", () => downloadClaimJson(claim));
    screen.querySelector("#newClaim").addEventListener("click", resetForNewClaim);
    screen.querySelector("#showRecent").addEventListener("click", renderRecentClaims);
  }

  function renderSubmittedSummary(claim) {
    return `
      <dl class="summary-box summary-grid">
        <div class="summary-row">
          <dt>Kunde</dt>
          <dd>${escapeHtml(claim.customer.customerName)}</dd>
        </div>
        <div class="summary-row">
          <dt>Beleg</dt>
          <dd>${escapeHtml(claim.source.orderNo)} · ${escapeHtml(claim.source.deliveryNoteNo)}</dd>
        </div>
        <div class="summary-row">
          <dt>Produkt</dt>
          <dd>${escapeHtml(claim.product.itemNo)} · ${escapeHtml(claim.product.description)}</dd>
        </div>
        <div class="summary-row">
          <dt>Fehlerbild</dt>
          <dd>${escapeHtml(claim.problem.categoryLabel)}</dd>
        </div>
        <div class="summary-row">
          <dt>Beschreibung</dt>
          <dd>${escapeHtml(claim.problem.description)}</dd>
        </div>
        <div class="summary-row">
          <dt>Fotos</dt>
          <dd>${claim.photos.length} Foto(s)</dd>
        </div>
      </dl>
    `;
  }

  function renderRecentClaims() {
    const target = screen.querySelector("#recentClaims");
    const stored = JSON.parse(localStorage.getItem("reklamationen") || "[]");

    if (!stored.length) {
      target.innerHTML = `<div class="info-box" style="margin-top: 1rem;">Keine lokalen Vorgänge vorhanden.</div>`;
      return;
    }

    target.innerHTML = `
      <div class="card-list" style="margin-top: 1rem;">
        ${stored.map((claim) => `
          <div class="result-card" role="article">
            <div class="card-topline">
              <span class="tag">${escapeHtml(claim.claimId)}</span>
              <span class="tag">${escapeHtml(claim.problem?.categoryLabel || "—")}</span>
            </div>
            <h3>${escapeHtml(claim.customer?.customerName || "Unbekannter Kunde")}</h3>
            <div class="meta-grid">
              <div><strong>Beleg:</strong> ${escapeHtml(claim.source?.orderNo || "—")} · ${escapeHtml(claim.source?.deliveryNoteNo || "—")}</div>
              <div><strong>Produkt:</strong> ${escapeHtml(claim.product?.itemNo || "—")}</div>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  function downloadClaimJson(claim) {
    const blob = new Blob([JSON.stringify(claim, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${claim.claimId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function resetForNewClaim() {
    stopDictation();
    state.step = "lookup";
    state.query = "";
    state.results = [];
    state.selectedOrder = null;
    state.selectedItem = null;
    state.description = "";
    state.category = "";
    state.photos = [];
    state.submittedClaim = null;
    render({ scrollToTop: true });
  }

  function renderCustomerBanner(order) {
    return `
      <div class="customer-banner">
        <strong>${escapeHtml(order.customerName)}</strong>
        <span>${escapeHtml(order.project)}</span>
        <span>${escapeHtml(order.address)} · Ansprechpartner: ${escapeHtml(order.contact)}</span>
        <span>Auftrag ${escapeHtml(order.orderNo)} · Lieferschein ${escapeHtml(order.deliveryNoteNo)}</span>
      </div>
    `;
  }

  function renderSelectedProductBanner(item, showBatch = true) {
    return `
      <div class="customer-banner">
        <strong>${escapeHtml(item.description)}</strong>
        <span>Artikel ${escapeHtml(item.itemNo)} · ${escapeHtml(item.quantity)}${showBatch && state.selectedBatch ? ` · Produktionscharge ${escapeHtml(state.selectedBatch)}` : ""}</span>
      </div>
    `;
  }

  function ensureOrderOrReset() {
    if (!state.selectedOrder) {
      state.step = "lookup";
      render({ scrollToTop: true });
      throw new Error("No order selected");
    }
  }

  function ensureOrderAndItemOrReset() {
    if (!state.selectedOrder || !state.selectedItem) {
      state.step = state.selectedOrder ? "product" : "lookup";
      render();
      throw new Error("Missing order or item");
    }
  }

  function getCategoryLabel(value) {
    return PROBLEM_CATEGORIES.find((category) => category.value === value)?.label || "";
  }

  function createClaimId(date) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const random = Math.floor(Math.random() * 9000 + 1000);
    return `REK-${yyyy}${mm}${dd}-${random}`;
  }

  function notify(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2800);
  }

  function normalize(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace(/–/g, "-");
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) {
      return;
    }

    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js").catch((error) => {
        console.info("Service Worker not registered.", error);
      });
    });
  }

  init();
})();

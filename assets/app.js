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

  function render() {
    renderStepper();
    switch (state.step) {
      case "lookup":
        renderLookup();
        break;
      case "product":
        renderProductSelection();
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
    window.scrollTo({ top: 0, behavior: "smooth" });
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
            <input id="lookupInput" type="search" inputmode="search" placeholder="z. B. RA-10042 oder LS-2026-0412" value="${escapeHtml(state.query)}" autofocus />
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

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      state.query = input.value.trim();
      performLookup(state.query);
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

  function performLookup(rawQuery) {
    const query = normalize(rawQuery);
    if (!query) {
      notify("Bitte zuerst eine Auftrags- oder Lieferscheinnummer eingeben.");
      return;
    }

    state.results = DATA.orders.filter((order) => {
      const haystack = [
        order.orderNo,
        order.deliveryNoteNo,
        order.customerNo,
        order.customerName
      ].map(normalize);
      return haystack.some((value) => value.includes(query));
    });

    const resultContainer = document.getElementById("lookupResults");
    resultContainer.innerHTML = renderLookupResults();
    bindResultCards();

    if (state.results.length === 0) {
      notify("Kein Demo-Auftrag gefunden. Probiere eine der Demo-Nummern.");
    } else if (state.results.length === 1) {
      notify("Ein Auftrag gefunden.");
    } else {
      notify(`${state.results.length} passende Aufträge gefunden.`);
    }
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
        state.step = "product";
        render();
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
          <p>Der Auftrag ist gefunden. Jetzt nur noch die betroffene Position antippen.</p>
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
              <div><strong>Charge:</strong> ${escapeHtml(item.batch)}</div>
            </div>
          </button>
        `).join("")}
      </div>
    `;

    screen.querySelector("#backToLookup").addEventListener("click", () => {
      state.step = "lookup";
      render();
    });

    screen.querySelectorAll("[data-item-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = order.items.find((entry) => entry.id === button.dataset.itemId);
        if (!item) {
          notify("Position konnte nicht geladen werden.");
          return;
        }
        state.selectedItem = item;
        state.step = "description";
        render();
      });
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
        <button class="ghost-btn" type="button" id="backToProduct">Zurück</button>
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

    screen.querySelector("#backToProduct").addEventListener("click", () => {
      stopDictation();
      state.step = "product";
      render();
    });

    screen.querySelector("#toPhotos").addEventListener("click", () => {
      stopDictation();
      state.description = textarea.value.trim();
      if (state.description.length < 12) {
        notify("Bitte eine kurze Problembeschreibung eintragen.");
        return;
      }
      state.step = "photos";
      render();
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
      render();
    });

    screen.querySelector("#toCategory").addEventListener("click", () => {
      state.step = "category";
      render();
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
      render();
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
        render();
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
        batch: item.batch,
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
      appVersion: "1.0.0-prototype"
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
      render();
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
    render();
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

  function renderSelectedProductBanner(item) {
    return `
      <div class="customer-banner">
        <strong>${escapeHtml(item.description)}</strong>
        <span>Artikel ${escapeHtml(item.itemNo)} · ${escapeHtml(item.quantity)} · Charge ${escapeHtml(item.batch)}</span>
      </div>
    `;
  }

  function ensureOrderOrReset() {
    if (!state.selectedOrder) {
      state.step = "lookup";
      render();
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

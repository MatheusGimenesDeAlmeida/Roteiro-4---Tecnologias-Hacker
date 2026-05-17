// ============================================================
// popup.js — Interface do Popup
// ============================================================

"use strict";

let currentTabId = null;
let currentData = null;

// ── Inicialização ─────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  currentTabId = tab.id;

  // Solicitar estado atual ao background
  try {
    const state = await browser.runtime.sendMessage({ type: "GET_STATE", tabId: currentTabId });
    if (state) renderAll(state);
  } catch (_) {}

  // Escutar atualizações em tempo real
  browser.runtime.onMessage.addListener((msg) => {
    if (msg.type === "DATA_UPDATE" && msg.tabId === currentTabId) {
      renderAll(msg.data);
    }
  });

  setupTabs();
  setupStorageTabs();
  setupClearButton();
});

// ── Navegação entre abas ──────────────────────────────────────
function setupTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      const target = document.getElementById(`tab-${btn.dataset.tab}`);
      if (target) target.classList.add("active");
    });
  });
}

// ── Sub-abas do Storage ───────────────────────────────────────
function setupStorageTabs() {
  document.querySelectorAll(".storage-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".storage-tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".storage-list").forEach((l) => l.classList.remove("active"));
      btn.classList.add("active");
      const key = btn.dataset.storage;
      const list = document.getElementById(
        `list-storage-${key === "indexedDB" ? "indexeddb" : key}`
      );
      if (list) list.classList.add("active");
    });
  });
}

// ── Botão limpar ──────────────────────────────────────────────
function setupClearButton() {
  document.getElementById("btn-clear").addEventListener("click", async () => {
    await browser.runtime.sendMessage({ type: "CLEAR_TAB", tabId: currentTabId });
  });
}

// ── Renderização principal ────────────────────────────────────
function renderAll(data) {
  currentData = data;
  renderScore(data.score, data.scoreLabel);
  renderCounters(data);
  renderThirdParties(data.thirdParties || []);
  renderStorage(data.storage || { local: [], session: [], indexedDB: [] });
  renderCookies(data.cookies || []);
  renderFingerprints(data.fingerprints || []);
  renderThreats(data.threats || []);
}

// ── Score ─────────────────────────────────────────────────────
function renderScore(score, scoreLabel) {
  const numEl = document.getElementById("score-number");
  const labelEl = document.getElementById("score-label");
  const ringEl = document.getElementById("ring-fill");

  const safeScore = typeof score === "number" ? score : 100;
  const sl = scoreLabel || getScoreLabel(safeScore);

  numEl.textContent = safeScore;
  numEl.className = `score-number ${sl.color}`;
  labelEl.textContent = sl.label;

  const colorMap = { green: "#22c55e", yellow: "#eab308", orange: "#f97316", red: "#ef4444" };
  if (ringEl) {
    const circumference = 314.16;
    ringEl.style.strokeDashoffset = circumference * (1 - safeScore / 100);
    ringEl.style.stroke = colorMap[sl.color] || "#22c55e";
  }
}

function getScoreLabel(score) {
  if (score >= 80) return { label: "Seguro", color: "green" };
  if (score >= 50) return { label: "Moderado", color: "yellow" };
  if (score >= 20) return { label: "Arriscado", color: "orange" };
  return { label: "Perigoso", color: "red" };
}

// ── Contadores do Resumo ──────────────────────────────────────
function renderCounters(data) {
  const thirdCount = new Set((data.thirdParties || []).map((t) => t.domain)).size;
  const storageCount =
    (data.storage?.local?.length || 0) +
    (data.storage?.session?.length || 0) +
    (data.storage?.indexedDB?.length || 0);
  const superCount =
    (data.supercookies?.hsts?.length || 0) +
    (data.supercookies?.etag?.length || 0);

  setText("cnt-third", thirdCount);
  setText("cnt-cookies", (data.cookies || []).length);
  setText("cnt-storage", storageCount);
  setText("cnt-fp", (data.fingerprints || []).length);
  setText("cnt-threats", (data.threats || []).length);
  setText("cnt-super", superCount);

  setText("cnt-third-detail", thirdCount);
  setText("cnt-storage-detail", storageCount);
  setText("cnt-cookies-detail", (data.cookies || []).length);
  setText("cnt-fp-detail", (data.fingerprints || []).length);
  setText("cnt-threats-detail", (data.threats || []).length);
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

// ── Terceiros ─────────────────────────────────────────────────
function renderThirdParties(list) {
  const container = document.getElementById("list-third");
  if (!list.length) {
    container.innerHTML = '<p class="empty-state">Nenhum rastreador externo identificado nessa página.</p>';
    return;
  }

  // Agrupar por domínio
  const grouped = {};
  for (const item of list) {
    if (!grouped[item.domain]) grouped[item.domain] = [];
    grouped[item.domain].push(item.type);
  }

  container.innerHTML = Object.entries(grouped)
    .map(([domain, types]) => {
      const uniqueTypes = [...new Set(types)];
      const tags = uniqueTypes.map((t) => `<span class="tag ${tagClass(t)}">${t}</span>`).join(" ");
      return `
        <div class="list-item">
          <div class="item-title">${escHtml(domain)}</div>
          <div class="item-meta">${tags}</div>
        </div>`;
    })
    .join("");
}

function tagClass(type) {
  const map = {
    script: "tag-script", image: "tag-image", sub_frame: "tag-frame",
    xmlhttprequest: "tag-xhr", font: "tag-font", media: "tag-media",
    websocket: "tag-ws", stylesheet: "tag-style",
  };
  return map[type] || "tag-other";
}

// ── Storage ───────────────────────────────────────────────────
function renderStorage(storage) {
  renderStorageList("list-storage-local", storage.local || [], "localStorage");
  renderStorageList("list-storage-session", storage.session || [], "sessionStorage");
  renderStorageList("list-storage-indexeddb", storage.indexedDB || [], "indexedDB");
}

function renderStorageList(id, items, type) {
  const el = document.getElementById(id);
  if (!items.length) {
    el.innerHTML = `<p class="empty-state">Nada armazenado em ${escHtml(type)} por enquanto.</p>`;
    return;
  }
  el.innerHTML = items
    .map(
      (item) => `
      <div class="list-item">
        <div class="item-title">${escHtml(item.key || item.operation || "(desconhecido)")}</div>
        <div class="item-meta">
          <span>${escHtml(item.operation || "snapshot")}</span>
          <span>${item.size ? item.size + " B" : ""}</span>
          <span>${escHtml(item.domain || "")}</span>
          ${item.isThirdParty ? '<span style="color:var(--orange)">3ª parte</span>' : ""}
          <span>${fmtTime(item.timestamp)}</span>
        </div>
      </div>`
    )
    .join("");
}

// ── Cookies ───────────────────────────────────────────────────
function renderCookies(cookies) {
  const wrap = document.getElementById("table-cookies");
  if (!cookies.length) {
    wrap.innerHTML = '<p class="empty-state">Nenhum cookie encontrado — ou a página ainda está carregando.</p>';
    return;
  }
  const rows = cookies
    .map(
      (c) => `
      <tr>
        <td title="${escHtml(c.name)}">${escHtml(truncate(c.name, 16))}</td>
        <td>${escHtml(truncate(c.domain, 18))}</td>
        <td class="cookie-${c.party}">${c.party === "first" ? "1ª" : "3ª"}</td>
        <td class="cookie-${c.persistence}">${c.persistence === "session" ? "Sessão" : "Persistente"}</td>
      </tr>`
    )
    .join("");
  wrap.innerHTML = `
    <table class="cookies-table">
      <thead><tr>
        <th>Nome</th><th>Domínio</th><th>Parte</th><th>Tipo</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

// ── Fingerprinting ────────────────────────────────────────────
function renderFingerprints(fps) {
  const container = document.getElementById("list-fp");
  if (!fps.length) {
    container.innerHTML = '<p class="empty-state">Nenhuma coleta de impressão digital detectada até agora.</p>';
    return;
  }
  container.innerHTML = fps
    .map(
      (fp) => `
      <div class="list-item fp-${fp.fpType}">
        <div class="item-title">${escHtml(fp.method)}</div>
        <div class="item-meta">
          <span class="tag tag-${fpTagClass(fp.fpType)}">${escHtml(fp.fpType)}</span>
          <span>${fmtTime(fp.timestamp)}</span>
        </div>
      </div>`
    )
    .join("");
}

function fpTagClass(t) {
  return { canvas: "image", webgl: "frame", audio: "ws" }[t] || "other";
}

// ── Ameaças ───────────────────────────────────────────────────
function renderThreats(threats) {
  const container = document.getElementById("list-threats");
  if (!threats.length) {
    container.innerHTML = '<p class="empty-state">Tudo tranquilo — nenhum comportamento suspeito identificado.</p>';
    return;
  }
  container.innerHTML = threats
    .map(
      (t) => `
      <div class="list-item">
        <div class="item-title">
          <span class="severity-${t.severity}">[${escHtml(t.severity)}]</span>
          ${escHtml(t.category)}
        </div>
        <div class="item-meta">
          <span>${escHtml(truncate(t.detail, 48))}</span>
          <span>${fmtTime(t.timestamp)}</span>
        </div>
      </div>`
    )
    .join("");
}

// ── Utilitários ───────────────────────────────────────────────
function escHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function truncate(str, n) {
  return str && str.length > n ? str.slice(0, n) + "…" : str || "";
}

function fmtTime(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

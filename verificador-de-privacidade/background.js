// ============================================================
// background.js — Background Script
// Gerencia estado por aba, monitora rede, cookies e score
// ============================================================

"use strict";

// ── Estado global por tabId ───────────────────────────────────
const tabState = {};

function initTab(tabId) {
  tabState[tabId] = {
    thirdParties: [],
    cookies: [],
    storage: { local: [], session: [], indexedDB: [] },
    fingerprints: [],
    threats: [],
    supercookies: { hsts: [], etag: [] },
    score: 100,
    url: "",
  };
}

function getTab(tabId) {
  if (!tabState[tabId]) initTab(tabId);
  return tabState[tabId];
}

// ── Utilitários de domínio ────────────────────────────────────
function getHostname(url) {
  try {
    return new URL(url).hostname;
  } catch (_) {
    return "";
  }
}

function getBaseDomain(hostname) {
  if (!hostname) return "";
  const parts = hostname.split(".");
  if (parts.length <= 2) return hostname;
  return parts.slice(-2).join(".");
}

function isThirdParty(reqUrl, tabUrl) {
  const reqHost = getBaseDomain(getHostname(reqUrl));
  const tabHost = getBaseDomain(getHostname(tabUrl));
  if (!reqHost || !tabHost) return false;
  return reqHost !== tabHost;
}

// ── Cálculo do Privacy Score ──────────────────────────────────
function computeScore(state) {
  let score = 100;

  // Terceiros: penalidade escalonada com cap por faixa
  const thirdCount = new Set(state.thirdParties.map((t) => t.domain)).size;
  if      (thirdCount >= 50) score -= 20;
  else if (thirdCount >= 21) score -= 15;
  else if (thirdCount >= 6)  score -= 10;
  else if (thirdCount >= 1)  score -= 5;

  // Fingerprinting: -15 fixo se qualquer tipo foi detectado
  const fpTypes = new Set(state.fingerprints.map((f) => f.fpType));
  if (fpTypes.size > 0) score -= 15;

  // Cookies de 3ª parte: -10 fixo se houver algum
  const hasThirdCookies = state.cookies.some((c) => c.party === "third");
  if (hasThirdCookies) score -= 10;

  // Storage externo: -5 fixo se houver qualquer entrada de terceiro
  const hasExternalStorage = state.storage.local.some((s) => s.isThirdParty);
  if (hasExternalStorage) score -= 5;

  // Ameaças/hijacking: -15 fixo se houver qualquer ameaça
  const hasThreats = state.threats.length > 0;
  if (hasThreats) score -= 15;

  // Supercookies: -8 por domínio único, cap em -16 (máximo 2 domínios contam)
  const superDomains = new Set([
    ...state.supercookies.hsts.map((s) => s.domain),
    ...state.supercookies.etag.map((s) => s.domain),
  ]);
  score -= Math.min(superDomains.size * 8, 16);

  return Math.max(0, Math.min(100, score));
}

function scoreLabel(score) {
  if (score >= 80) return { label: "Seguro", color: "green" };
  if (score >= 50) return { label: "Moderado", color: "yellow" };
  if (score >= 20) return { label: "Arriscado", color: "orange" };
  return { label: "Perigoso", color: "red" };
}

// ── Notificar popup ───────────────────────────────────────────
function notifyPopup(tabId) {
  const state = getTab(tabId);
  state.score = computeScore(state);
  try {
    browser.runtime.sendMessage({
      type: "DATA_UPDATE",
      tabId,
      data: {
        thirdParties: state.thirdParties,
        cookies: state.cookies,
        storage: state.storage,
        fingerprints: state.fingerprints,
        threats: state.threats,
        supercookies: state.supercookies,
        score: state.score,
        scoreLabel: scoreLabel(state.score),
      },
    });
  } catch (_) {}
}

// ============================================================
// ENTREGÁVEL 1 — DOMÍNIOS DE TERCEIRA PARTE
// ============================================================

const RESOURCE_TYPES = [
  "script", "image", "sub_frame", "stylesheet",
  "xmlhttprequest", "font", "media", "websocket", "other",
];

browser.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (!details.tabId || details.tabId < 0) return;
    const tabId = details.tabId;

    browser.tabs.get(tabId).then((tab) => {
      if (!tab || !tab.url) return;
      const state = getTab(tabId);
      if (!state.url) state.url = tab.url;

      if (!isThirdParty(details.url, tab.url)) return;

      const domain = getHostname(details.url);
      const alreadyExists = state.thirdParties.some(
        (t) => t.domain === domain && t.type === details.type
      );
      if (!alreadyExists) {
        state.thirdParties.push({
          domain,
          type: details.type || "other",
          url: details.url,
          timestamp: Date.now(),
        });
        notifyPopup(tabId);
      }
    }).catch(() => {});
  },
  { urls: ["<all_urls>"] },
  []
);

// ============================================================
// ENTREGÁVEL 4 — SUPERCOOKIES (HSTS / ETag)
// ============================================================

const TRACKING_DOMAINS = [
  "doubleclick.net", "googlesyndication.com", "facebook.net",
  "analytics.google.com", "scorecardresearch.com", "quantserve.com",
];

function isKnownTracker(url) {
  const host = getHostname(url);
  return TRACKING_DOMAINS.some((d) => host.endsWith(d));
}

browser.webRequest.onHeadersReceived.addListener(
  (details) => {
    if (!details.tabId || details.tabId < 0) return;
    const tabId = details.tabId;

    browser.tabs.get(tabId).then((tab) => {
      if (!tab || !tab.url) return;
      const state = getTab(tabId);
      const reqHost = getHostname(details.url);
      const isThird = isThirdParty(details.url, tab.url);

      for (const header of details.responseHeaders || []) {
        const name = header.name.toLowerCase();

        // HSTS Supercookie
        if (name === "strict-transport-security") {
          const alreadyHSTS = state.supercookies.hsts.some(
            (s) => s.domain === reqHost
          );
          if (!alreadyHSTS) {
            state.supercookies.hsts.push({
              domain: reqHost,
              value: header.value,
              timestamp: Date.now(),
            });
            notifyPopup(tabId);
          }
        }

        // ETag Supercookie (de terceiros conhecidos)
        if (name === "etag" && isThird && isKnownTracker(details.url)) {
          const alreadyETag = state.supercookies.etag.some(
            (s) => s.domain === reqHost
          );
          if (!alreadyETag) {
            state.supercookies.etag.push({
              domain: reqHost,
              etag: header.value,
              timestamp: Date.now(),
            });
            notifyPopup(tabId);
          }
        }
      }
    }).catch(() => {});
  },
  { urls: ["<all_urls>"] },
  ["responseHeaders"]
);

// ============================================================
// ENTREGÁVEL 4 — COOKIES
// ============================================================

browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "loading" && tab.url) {
    const existing = tabState[tabId];
    if (!existing || existing.url !== tab.url) {
      initTab(tabId);
      getTab(tabId).url = tab.url;
    }
  }

  if (changeInfo.status !== "complete" || !tab.url) return;
  if (tab.url.startsWith("about:") || tab.url.startsWith("moz-extension:")) return;

  const tabHost = getHostname(tab.url);
  const tabBaseDomain = getBaseDomain(tabHost);

  browser.cookies.getAll({ url: tab.url }).then((cookies) => {
    const state = getTab(tabId);
    state.cookies = cookies.map((cookie) => {
      const cookieDomain = cookie.domain.replace(/^\./, "");
      const cookieBase = getBaseDomain(cookieDomain);
      const party = cookieBase === tabBaseDomain ? "first" : "third";
      const persistence = cookie.expirationDate ? "persistent" : "session";
      return {
        name: cookie.name,
        domain: cookie.domain,
        party,
        persistence,
        httpOnly: cookie.httpOnly,
        secure: cookie.secure,
        sameSite: cookie.sameSite,
        expirationDate: cookie.expirationDate || null,
        size: (cookie.name + cookie.value).length,
      };
    });
    notifyPopup(tabId);
  }).catch(() => {});
});

// ============================================================
// MENSAGENS DO CONTENT SCRIPT
// ============================================================

browser.runtime.onMessage.addListener((message, sender) => {
  // Mensagens do popup não têm sender.tab; elas enviam tabId no próprio payload.
  // Mensagens de content scripts têm sender.tab.id.
  const tabId = sender.tab ? sender.tab.id : message.tabId;
  if (!tabId) return;
  const state = getTab(tabId);

  switch (message.type) {
    case "FINGERPRINT": {
      const fp = { ...message.payload, tabId };
      // Deduplicar por tipo+método em 100ms
      const key = `${fp.fpType}:${fp.method}`;
      const recent = state.fingerprints.find(
        (f) => `${f.fpType}:${f.method}` === key &&
          Math.abs(f.timestamp - fp.timestamp) < 100
      );
      if (!recent) {
        state.fingerprints.push(fp);
        notifyPopup(tabId);
      }
      break;
    }

    case "HIJACK_ATTEMPT": {
      const threat = { ...message.payload, tabId };
      state.threats.push(threat);
      notifyPopup(tabId);
      break;
    }

    case "STORAGE_ACCESS":
    case "STORAGE_SNAPSHOT": {
      const entry = { ...message.payload };
      const tabUrl = state.url || (sender.tab && sender.tab.url) || "";
      entry.isThirdParty = isThirdParty(
        `https://${entry.domain}`,
        tabUrl
      );

      if (entry.storageType === "localStorage") {
        state.storage.local.push(entry);
      } else if (entry.storageType === "sessionStorage") {
        state.storage.session.push(entry);
      } else if (entry.storageType === "indexedDB") {
        state.storage.indexedDB.push(entry);
      }
      notifyPopup(tabId);
      break;
    }

    case "GET_STATE": {
      // Popup pede estado ao abrir
      const score = computeScore(state);
      state.score = score;
      return Promise.resolve({
        ...state,
        scoreLabel: scoreLabel(score),
      });
    }

    case "CLEAR_TAB": {
      initTab(tabId);
      notifyPopup(tabId);
      break;
    }
  }
});

// ── Limpeza quando aba fecha ──────────────────────────────────
browser.tabs.onRemoved.addListener((tabId) => {
  delete tabState[tabId];
});

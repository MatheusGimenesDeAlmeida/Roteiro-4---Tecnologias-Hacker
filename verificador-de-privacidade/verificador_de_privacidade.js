// ============================================================
// privacy_monitor.js — Content Script
// Injetado em document_start para interceptar APIs antes da página
// ============================================================

(function () {
  "use strict";

  // ── Utilitários ──────────────────────────────────────────────
  const pageOrigin = location.hostname;
  const pageHref = location.href;

  function sendToBg(type, payload) {
    try {
      browser.runtime.sendMessage({ type, payload, tabId: null });
    } catch (_) {}
  }

  function getHostname(url) {
    try {
      return new URL(url).hostname;
    } catch (_) {
      return "";
    }
  }

  function isThirdParty(url) {
    const host = getHostname(url);
    if (!host || !pageOrigin) return false;
    return !host.endsWith(pageOrigin) && !pageOrigin.endsWith(host);
  }

  // Debounce por chave para evitar duplicatas em < 100 ms
  const debounceMap = new Map();
  function debounce(key) {
    const now = Date.now();
    const last = debounceMap.get(key) || 0;
    if (now - last < 100) return true; // skip
    debounceMap.set(key, now);
    return false;
  }

  // ============================================================
  // ENTREGÁVEL 5 — BROWSER FINGERPRINTING (MÁXIMA PRIORIDADE)
  // ============================================================

  function recordFingerprint(fpType, method) {
    if (debounce(`${fpType}:${method}`)) return;
    const payload = {
      fpType,
      method,
      timestamp: Date.now(),
      url: pageHref,
    };
    sendToBg("FINGERPRINT", payload);
  }

  // ── Canvas API ───────────────────────────────────────────────
  (function hookCanvas() {
    try {
      const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function (...args) {
        recordFingerprint("canvas", "toDataURL");
        return origToDataURL.apply(this, args);
      };

      const origToBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (...args) {
        recordFingerprint("canvas", "toBlob");
        return origToBlob.apply(this, args);
      };

      const origGetImageData = CanvasRenderingContext2D.prototype.getImageData;
      CanvasRenderingContext2D.prototype.getImageData = function (...args) {
        recordFingerprint("canvas", "getImageData");
        return origGetImageData.apply(this, args);
      };
    } catch (e) {}
  })();

  // ── WebGL API ────────────────────────────────────────────────
  (function hookWebGL() {
    try {
      const origGetParam = WebGLRenderingContext.prototype.getParameter;
      WebGLRenderingContext.prototype.getParameter = function (param) {
        // WEBGL_debug_renderer_info expõe GPU
        if (param === 37445 || param === 37446) {
          recordFingerprint("webgl", "getParameter(RENDERER_INFO)");
        } else {
          recordFingerprint("webgl", "getParameter");
        }
        return origGetParam.apply(this, arguments);
      };
    } catch (e) {}

    try {
      const origGetParam2 = WebGL2RenderingContext.prototype.getParameter;
      WebGL2RenderingContext.prototype.getParameter = function (param) {
        if (param === 37445 || param === 37446) {
          recordFingerprint("webgl", "getParameter2(RENDERER_INFO)");
        } else {
          recordFingerprint("webgl", "getParameter2");
        }
        return origGetParam2.apply(this, arguments);
      };
    } catch (e) {}

    // Detectar getExtension para WEBGL_debug_renderer_info
    try {
      const origGetExt = WebGLRenderingContext.prototype.getExtension;
      WebGLRenderingContext.prototype.getExtension = function (name) {
        if (name === "WEBGL_debug_renderer_info") {
          recordFingerprint("webgl", "getExtension(WEBGL_debug_renderer_info)");
        }
        return origGetExt.apply(this, arguments);
      };
    } catch (e) {}
  })();

  // ── AudioContext API ─────────────────────────────────────────
  (function hookAudio() {
    try {
      const origCreateOsc = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function (...args) {
        recordFingerprint("audio", "createOscillator");
        return origCreateOsc.apply(this, args);
      };

      const origCreateDyn = AudioContext.prototype.createDynamicsCompressor;
      AudioContext.prototype.createDynamicsCompressor = function (...args) {
        recordFingerprint("audio", "createDynamicsCompressor");
        return origCreateDyn.apply(this, args);
      };
    } catch (e) {}

    try {
      const origStartRendering = OfflineAudioContext.prototype.startRendering;
      OfflineAudioContext.prototype.startRendering = function (...args) {
        recordFingerprint("audio", "startRendering");
        return origStartRendering.apply(this, args);
      };
    } catch (e) {}
  })();

  // ============================================================
  // ENTREGÁVEL 2 — HIJACKING E HOOKING
  // ============================================================

  function recordThreat(category, detail, severity) {
    const payload = {
      category,
      detail,
      severity,
      timestamp: Date.now(),
      url: pageHref,
    };
    sendToBg("HIJACK_ATTEMPT", payload);
  }

  // ── Redirecionamentos não autorizados (HIGH) ─────────────────
  (function hookLocation() {
    try {
      const origAssign = window.location.assign.bind(window.location);
      window.location.assign = function (url) {
        recordThreat("redirect", `location.assign → ${url}`, "HIGH");
        return origAssign(url);
      };
    } catch (e) {}

    try {
      const origReplace = window.location.replace.bind(window.location);
      window.location.replace = function (url) {
        recordThreat("redirect", `location.replace → ${url}`, "HIGH");
        return origReplace(url);
      };
    } catch (e) {}

    // Interceptar setter de href via defineProperty
    try {
      const locProto = Object.getPrototypeOf(window.location);
      const hrefDesc = Object.getOwnPropertyDescriptor(locProto, "href");
      if (hrefDesc && hrefDesc.set) {
        const origSetter = hrefDesc.set;
        Object.defineProperty(locProto, "href", {
          get: hrefDesc.get,
          set(val) {
            recordThreat("redirect", `location.href = ${val}`, "HIGH");
            origSetter.call(this, val);
          },
          configurable: true,
        });
      }
    } catch (e) {}
  })();

  // ── Sobrescrita de funções nativas (LOW) ─────────────────────
  (function hookNatives() {
    const origDocWrite = document.write.bind(document);
    try {
      document.write = function (...args) {
        recordThreat("native_override", "document.write sobrescrito", "LOW");
        return origDocWrite(...args);
      };
    } catch (e) {}

    const origEval = window.eval;
    try {
      window.eval = function (...args) {
        recordThreat("native_override", "eval sobrescrito/chamado", "LOW");
        return origEval.apply(this, args);
      };
    } catch (e) {}

    const origFunction = Function;
    try {
      // Só registrar se Function for chamado para construir código dinâmico
      window.Function = function (...args) {
        if (args.length > 0) {
          recordThreat("native_override", "Function constructor chamado", "LOW");
        }
        return new origFunction(...args);
      };
      Object.setPrototypeOf(window.Function, origFunction);
    } catch (e) {}
  })();

  // ── Scripts externos injetados dinamicamente (MEDIUM) ────────
  (function observeDOMScripts() {
    try {
      const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (node.tagName === "SCRIPT" && node.src) {
              if (isThirdParty(node.src)) {
                recordThreat(
                  "dynamic_script",
                  `Script externo injetado: ${node.src}`,
                  "MEDIUM"
                );
              }
            }
          }
        }
      });
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
    } catch (e) {}
  })();

  // ============================================================
  // ENTREGÁVEL 3 — WEB STORAGE E INDEXEDDB
  // ============================================================

  function recordStorage(storageType, operation, key, value, domain) {
    const size = value ? new Blob([String(value)]).size : 0;
    sendToBg("STORAGE_ACCESS", {
      storageType,
      operation,
      key,
      size,
      domain: domain || pageOrigin,
      timestamp: Date.now(),
    });
  }

  // ── localStorage ─────────────────────────────────────────────
  (function hookLocalStorage() {
    try {
      const origSetItem = Storage.prototype.setItem;
      const origGetItem = Storage.prototype.getItem;
      const origRemoveItem = Storage.prototype.removeItem;

      Storage.prototype.setItem = function (key, value) {
        const type = this === window.localStorage ? "localStorage" : "sessionStorage";
        recordStorage(type, "setItem", key, value, pageOrigin);
        return origSetItem.apply(this, arguments);
      };

      Storage.prototype.getItem = function (key) {
        const type = this === window.localStorage ? "localStorage" : "sessionStorage";
        recordStorage(type, "getItem", key, null, pageOrigin);
        return origGetItem.apply(this, arguments);
      };

      Storage.prototype.removeItem = function (key) {
        const type = this === window.localStorage ? "localStorage" : "sessionStorage";
        recordStorage(type, "removeItem", key, null, pageOrigin);
        return origRemoveItem.apply(this, arguments);
      };
    } catch (e) {}
  })();

  // ── IndexedDB ────────────────────────────────────────────────
  (function hookIndexedDB() {
    try {
      const origOpen = indexedDB.open.bind(indexedDB);
      indexedDB.open = function (name, version) {
        sendToBg("STORAGE_ACCESS", {
          storageType: "indexedDB",
          operation: "open",
          key: name,
          size: 0,
          domain: pageOrigin,
          timestamp: Date.now(),
        });
        return origOpen(name, version);
      };
    } catch (e) {}
  })();

  // ── Snapshot do estado atual de localStorage/sessionStorage ──
  (function snapshotStorage() {
    try {
      if (document.readyState === "complete" || document.readyState === "interactive") {
        takeSnapshot();
      } else {
        window.addEventListener("DOMContentLoaded", takeSnapshot, { once: true });
      }
    } catch (e) {}

    function takeSnapshot() {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          const val = localStorage.getItem(key);
          sendToBg("STORAGE_SNAPSHOT", {
            storageType: "localStorage",
            key,
            size: val ? new Blob([val]).size : 0,
            domain: pageOrigin,
            timestamp: Date.now(),
          });
        }
        for (let i = 0; i < sessionStorage.length; i++) {
          const key = sessionStorage.key(i);
          const val = sessionStorage.getItem(key);
          sendToBg("STORAGE_SNAPSHOT", {
            storageType: "sessionStorage",
            key,
            size: val ? new Blob([val]).size : 0,
            domain: pageOrigin,
            timestamp: Date.now(),
          });
        }
      } catch (e) {}
    }
  })();
})();

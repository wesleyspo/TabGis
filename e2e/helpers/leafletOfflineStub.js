/**
 * Reexporta o bridge de contingência do frontend para Playwright addInitScript.
 * Fonte única: frontend/vendor/leaflet-offline-bridge.js
 */
const path = require("node:path");

const BRIDGE_PATH = path.join(
  __dirname,
  "..",
  "..",
  "frontend",
  "vendor",
  "leaflet-offline-bridge.js"
);

/** @deprecated use BRIDGE_PATH with page.addInitScript({ path }) */
function installLeafletOfflineStub() {
  // Mantido para addInitScript(fn): o bridge auto-instala no load do ficheiro.
  if (typeof window !== "undefined" && typeof window.TabGisInstallLeafletOfflineBridge === "function") {
    window.TabGisInstallLeafletOfflineBridge();
  }
}

module.exports = { installLeafletOfflineStub, BRIDGE_PATH };

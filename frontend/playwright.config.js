// pruebas de pantalla (de punta a punta) con Playwright
// antes de correrlas: el backend y el frontend prendidos, y un usuario administrador para entrar
//   E2E_EMAIL=correo E2E_PASSWORD=clave npm run e2e
// la primera vez hay que bajar el navegador: npx playwright install chromium
import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "./e2e",
    // las pruebas siguen un flujo (orden -> cocina -> pago -> cierre), por eso van una detras de otra
    fullyParallel: false,
    workers: 1,
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: [["list"], ["html", { open: "never" }]],
    use: {
        baseURL: process.env.E2E_URL || "http://localhost:5173",
        viewport: { width: 1440, height: 900 },
        locale: "es-CO",
        screenshot: "only-on-failure",
        trace: "retain-on-failure",
        // si ya tienes Google Chrome instalado: E2E_CHROME=1 y no hace falta bajar otro navegador
        channel: process.env.E2E_CHROME ? "chrome" : undefined,
    },
});

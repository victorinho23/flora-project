// e2e/helpers.js
// cosas que usan todas las pruebas: entrar a Flora y llamar a la API con la sesion del navegador
import { expect } from "@playwright/test";

export const API = process.env.E2E_API || "http://localhost:4000/api";

// entra con el usuario de las variables E2E_EMAIL y E2E_PASSWORD y espera llegar al inicio
export async function login(page) {
    const email = process.env.E2E_EMAIL;
    const password = process.env.E2E_PASSWORD;
    if (!email || !password) throw new Error("Faltan E2E_EMAIL y E2E_PASSWORD (un usuario administrador)");

    await page.goto("/auth");
    await page.locator("#user-email").fill(email);
    await page.locator("#user-password").fill(password);
    await page.getByLabel(/Acepto las condiciones/).check();
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page).toHaveURL(/\/home/);
}

// token de la sesion que quedo en el navegador
export const tokenOf = (page) => page.evaluate(() => sessionStorage.getItem("token"));

// llamada a la API con el token (para preparar datos sin depender de otra pantalla)
export async function api(page, method, path, body) {
    const token = await tokenOf(page);
    const response = await page.request.fetch(`${API}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        data: body,
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok()) throw new Error(`${method} ${path}: ${json.error ?? response.status()}`);
    return json;
}

// acepta el dialogo de confirmacion de SweetAlert (el boton de confirmar)
export async function confirmDialog(page, name) {
    const button = page.locator(".swal2-confirm", { hasText: name });
    await button.click();
}

// cierra el aviso de exito si sale
export async function closeSuccess(page) {
    const ok = page.locator(".swal2-popup .swal2-confirm");
    if (await ok.isVisible().catch(() => false)) await ok.click();
}

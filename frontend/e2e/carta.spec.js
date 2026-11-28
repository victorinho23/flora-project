// e2e/carta.spec.js
// la carta digital del QR abre sin iniciar sesion y muestra los platillos
import { test, expect } from "@playwright/test";

test("la carta de una mesa abre sin sesión", async ({ page }) => {
    await page.goto("/carta/1");
    await expect(page.getByRole("heading", { name: "Nuestra carta" })).toBeVisible();
    await expect(page.getByText("Mesa 1")).toBeVisible();
    // o hay categorias con platillos, o el aviso de que se esta actualizando
    await expect(page.locator("main h2").first().or(page.getByText(/se está actualizando/))).toBeVisible();
});

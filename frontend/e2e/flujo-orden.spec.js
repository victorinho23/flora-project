// e2e/flujo-orden.spec.js
// el dia a dia del restaurante de punta a punta: llega una orden, la cocina la marca lista,
// el mesero la entrega, se cobra (cuenta dividida con propina) y aparece en el cierre de caja
import { test, expect } from "@playwright/test";
import { login, api, confirmDialog, closeSuccess } from "./helpers";

test.describe.configure({ mode: "serial" });

let orderId;
let tableNumber;

// fila de la tabla cuya primera columna (Id) es la orden (asi no se confunde con el numero de mesa)
const rowOf = (page, id) => page.locator("tbody tr").filter({ has: page.locator("td:first-child", { hasText: new RegExp(`^${id}$`) }) });

// se entra una sola vez y todas las pruebas usan la misma ventana
// (la sesion vive en sessionStorage y el login tiene limite de intentos por equipo)
let page;
test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    await login(page);
});
test.afterAll(async () => {
    await page?.close();
});

test("se crea una orden en una mesa libre", async () => {
    const { tables, open } = await api(page, "GET", "/orders/tables");
    const busy = new Set(open.map((o) => String(o.tableNumber)));
    const free = tables.find((t) => !busy.has(String(t.number)));
    test.skip(!free, "No hay mesas libres para la prueba");
    tableNumber = String(free.number);

    const dishes = await api(page, "GET", "/dishes");
    const dish = dishes.find((d) => d.is_active);
    test.skip(!dish, "No hay platillos habilitados");

    const created = await api(page, "POST", "/orders", { tableNumber, notes: "Prueba automática", items: [{ dishId: String(dish.id), quantity: 2 }] });
    orderId = created.orderId;
    expect(orderId).toBeTruthy();

    await page.goto("/orderList");
    await page.locator("#table-sort").selectOption("id-desc");
    await expect(rowOf(page, orderId)).toBeVisible();
});

test("la cocina ve la comanda y la marca lista", async () => {
    test.skip(!orderId, "No se creó la orden");
    await page.goto("/orderList");
    await page.getByRole("button", { name: "Más" }).click();
    await page.getByRole("menuitem", { name: "Cocina" }).click();
    const dialog = page.getByRole("dialog", { name: "Cocina" });
    const card = dialog.locator("li").filter({ hasText: `#${orderId} ·` }).first();
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Lista para entrega" }).click();
    await expect(dialog.getByText(`Mesa ${tableNumber}`).last()).toBeVisible();
});

test("se entrega y se cobra con cuenta dividida y propina", async () => {
    test.skip(!orderId, "No se creó la orden");
    await page.goto("/orderList");
    await page.locator("#table-sort").selectOption("id-desc");
    const row = rowOf(page, orderId);
    await row.getByRole("button", { name: "Ver detalle" }).click();

    await page.getByRole("button", { name: "Entregado a la mesa" }).click();
    await confirmDialog(page, "Entregado a la mesa");
    await closeSuccess(page);

    // el detalle sigue abierto despues de cambiar el estado
    await page.getByRole("button", { name: "Registrar pago" }).click();
    await page.getByRole("radio", { name: /10%/ }).click();
    await page.getByRole("button", { name: "Dividir cuenta" }).click();
    // parte 1 en efectivo con el valor justo, parte 2 queda en Nequi
    await page.locator("li").filter({ hasText: "Parte 1" }).getByRole("button", { name: "Justo" }).click();
    await expect(page.getByText("Las partes completan el total")).toBeVisible();

    await page.getByRole("button", { name: /^Cobrar \$/ }).click();
    await confirmDialog(page, "Cobrar");
    await expect(page.locator(".swal2-title", { hasText: "Pago registrado" })).toBeVisible();
    await closeSuccess(page);

    const order = await api(page, "GET", `/orders/${orderId}`);
    expect(order.status).toBe("PAGADA");
    expect(order.payments).toHaveLength(2);
    expect(order.tip).toBeGreaterThan(0);
});

test("el cobro aparece en el cierre de caja", async () => {
    test.skip(!orderId, "No se creó la orden");
    await page.goto("/orderList");
    await page.getByRole("button", { name: "Más" }).click();
    await page.getByRole("menuitem", { name: "Cierre de caja" }).click();
    const dialog = page.getByRole("dialog", { name: "Cierre de caja" });
    await expect(dialog.getByText(`#${orderId}`, { exact: true })).toBeVisible();
    await expect(dialog.getByText("Arqueo del cajón", { exact: true })).toBeVisible();
});

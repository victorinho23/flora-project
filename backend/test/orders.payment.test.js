// pruebas de las reglas del pago, el descuento de inventario y el cierre de caja
// se corren con: npm test (usa el runner que ya trae Node, no hay que instalar nada)
import { test } from "node:test";
import assert from "node:assert/strict";
import { validatePayment, planDeduction, summarizeCashClose } from "../src/features/orders/orders.payment.js";

test("sin forma de pago no deja cobrar", () => {
    assert.throws(() => validatePayment(10000, {}), { status: 400, field: "payment", message: "Elige cómo pagó el cliente" });
    assert.throws(() => validatePayment(10000, { method: "TARJETA" }), { status: 400 });
});

test("en efectivo calcula la devuelta", () => {
    assert.deepEqual(validatePayment(28500, { method: "EFECTIVO", received: 50000 }), { method: "EFECTIVO", received: 50000, change: 21500 });
    assert.deepEqual(validatePayment(8000, { method: "EFECTIVO", received: 8000 }), { method: "EFECTIVO", received: 8000, change: 0 });
});

test("en efectivo no deja cobrar si falta plata o el valor no sirve", () => {
    assert.throws(() => validatePayment(28500, { method: "EFECTIVO", received: 1000 }), /Faltan \$27\.500/);
    assert.throws(() => validatePayment(28500, { method: "EFECTIVO" }), /cuánto dinero/);
    assert.throws(() => validatePayment(28500, { method: "EFECTIVO", received: -5 }), /cuánto dinero/);
    assert.throws(() => validatePayment(28500, { method: "EFECTIVO", received: 30000.5 }), /cuánto dinero/);
});

test("Nequi y transferencia se toman por el total exacto", () => {
    assert.deepEqual(validatePayment(12000, { method: "NEQUI_DAVIPLATA" }), { method: "NEQUI_DAVIPLATA", received: 12000, change: 0 });
    assert.deepEqual(validatePayment(12000, { method: "TRANSFERENCIA", received: 99999 }), { method: "TRANSFERENCIA", received: 12000, change: 0 });
});

test("descuenta primero del lote que vence antes", () => {
    const lots = [
        { id: 2, quantity: 10, expiration: "2027-03-01" },
        { id: 1, quantity: 3, expiration: "2026-12-01" },
        { id: 3, quantity: 0, expiration: "2026-11-30" },
    ];
    assert.deepEqual(planDeduction(lots, 5), {
        takes: [{ id: 1, take: 3, left: 0 }, { id: 2, take: 2, left: 8 }],
        missing: 0,
    });
});

test("avisa lo que no alcanzó del inventario", () => {
    const result = planDeduction([{ id: 1, quantity: 2, expiration: "2026-12-01" }], 5);
    assert.deepEqual(result, { takes: [{ id: 1, take: 2, left: 0 }], missing: 3 });
    assert.deepEqual(planDeduction([], 4), { takes: [], missing: 4 });
});

test("el cierre de caja suma por forma de pago y saca el efectivo del cajón", () => {
    const summary = summarizeCashClose([
        { total: 28500, method: "EFECTIVO", received: 50000 },
        { total: 10000, method: "EFECTIVO", received: 10000 },
        { total: 12000, method: "NEQUI_DAVIPLATA", received: 12000 },
        { total: 7000, method: "TRANSFERENCIA", received: 7000 },
    ]);
    assert.equal(summary.count, 4);
    assert.equal(summary.total, 57500);
    assert.deepEqual(summary.byMethod.map((m) => [m.method, m.count, m.total]), [
        ["EFECTIVO", 2, 38500],
        ["NEQUI_DAVIPLATA", 1, 12000],
        ["TRANSFERENCIA", 1, 7000],
    ]);
    assert.deepEqual(summary.cash, { received: 60000, change: 21500, inDrawer: 38500 });
});

test("un día sin ventas da todo en cero", () => {
    const summary = summarizeCashClose([]);
    assert.equal(summary.total, 0);
    assert.deepEqual(summary.cash, { received: 0, change: 0, inDrawer: 0 });
});

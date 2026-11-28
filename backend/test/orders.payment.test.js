// pruebas de las reglas del pago, el descuento de inventario y el cierre de caja
// se corren con: npm test (usa el runner que ya trae Node, no hay que instalar nada)
import { test } from "node:test";
import assert from "node:assert/strict";
import { validatePayment, planDeduction, summarizeCashClose, cashCount } from "../src/features/orders/orders.payment.js";

test("sin forma de pago no deja cobrar", () => {
    assert.throws(() => validatePayment(10000, {}), { status: 400, field: "payment", message: "Elige cómo pagó el cliente" });
    assert.throws(() => validatePayment(10000, { method: "TARJETA" }), { status: 400 });
});

test("en efectivo calcula la devuelta", () => {
    const paid = validatePayment(28500, { method: "EFECTIVO", received: 50000 });
    assert.equal(paid.method, "EFECTIVO");
    assert.equal(paid.change, 21500);
    assert.equal(paid.total, 28500);
    assert.equal(validatePayment(8000, { method: "EFECTIVO", received: 8000 }).change, 0);
});

test("en efectivo no deja cobrar si falta plata o el valor no sirve", () => {
    assert.throws(() => validatePayment(28500, { method: "EFECTIVO", received: 1000 }), /Faltan \$27\.500/);
    assert.throws(() => validatePayment(28500, { method: "EFECTIVO" }), /cuánto dinero/);
    assert.throws(() => validatePayment(28500, { method: "EFECTIVO", received: -5 }), /cuánto dinero/);
    assert.throws(() => validatePayment(28500, { method: "EFECTIVO", received: 30000.5 }), /cuánto dinero/);
});

test("Nequi y transferencia se toman por el total exacto", () => {
    const nequi = validatePayment(12000, { method: "NEQUI_DAVIPLATA" });
    assert.deepEqual([nequi.method, nequi.received, nequi.change], ["NEQUI_DAVIPLATA", 12000, 0]);
    const transfer = validatePayment(12000, { method: "TRANSFERENCIA", received: 99999 });
    assert.deepEqual([transfer.method, transfer.received, transfer.change], ["TRANSFERENCIA", 12000, 0]);
});

test("cuenta dividida: las partes tienen que sumar el total", () => {
    const paid = validatePayment(30000, { parts: [{ method: "EFECTIVO", amount: 15000, received: 20000 }, { method: "NEQUI_DAVIPLATA", amount: 15000 }] });
    assert.equal(paid.method, "MIXTO");
    assert.equal(paid.change, 5000);
    assert.equal(paid.received, 35000);
    assert.throws(() => validatePayment(30000, { parts: [{ method: "EFECTIVO", amount: 10000, received: 10000 }, { method: "TRANSFERENCIA", amount: 10000 }] }), /Faltan \$10\.000/);
    assert.throws(() => validatePayment(30000, { parts: [{ method: "EFECTIVO", amount: 20000, received: 20000 }, { method: "TRANSFERENCIA", amount: 20000 }] }), /más que el total/);
});

test("propina y descuento cambian el total a cobrar", () => {
    const paid = validatePayment(20000, { tip: 2000, discount: 5000, discountReason: "Cumpleaños", method: "TRANSFERENCIA" });
    assert.deepEqual([paid.total, paid.tip, paid.discount], [17000, 2000, 5000]);
    assert.throws(() => validatePayment(20000, { discount: 1000, method: "EFECTIVO", received: 19000 }), /motivo/);
    assert.throws(() => validatePayment(20000, { discount: 25000, discountReason: "Error" }), /mayor que la cuenta/);
});

test("cortesía completa: no se cobra nada", () => {
    const paid = validatePayment(9000, { discount: 9000, discountReason: "Cortesía de la casa" });
    assert.deepEqual([paid.total, paid.parts.length, paid.method], [0, 0, null]);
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

test("el cierre cuenta cada parte de una cuenta dividida, propinas y descuentos", () => {
    const summary = summarizeCashClose([
        { charged: 30000, tip: 2000, discount: 1000, parts: [{ method: "EFECTIVO", amount: 10000, received: 20000 }, { method: "NEQUI_DAVIPLATA", amount: 20000, received: 20000 }] },
        { charged: 0, tip: 0, discount: 9000, parts: [] },
    ]);
    assert.equal(summary.total, 30000);
    assert.deepEqual([summary.tips, summary.discounts, summary.courtesies], [2000, 10000, 1]);
    assert.deepEqual(summary.cash, { received: 20000, change: 10000, inDrawer: 10000 });
});

test("arqueo: dice si cuadra, sobra o falta", () => {
    assert.deepEqual(cashCount(39500, 39500), { expected: 39500, counted: 39500, difference: 0, status: "cuadra" });
    assert.equal(cashCount(39500, 38000).status, "falta");
    assert.equal(cashCount(39500, 40000).difference, 500);
    assert.throws(() => cashCount(1000, -1), /contaste/);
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

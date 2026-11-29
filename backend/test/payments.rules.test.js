// pruebas de los medios de pago (a donde llega la plata) y de la referencia en el cobro
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanDestination, destinationQrText } from "../src/features/payments/payments.rules.js";
import { validatePayment } from "../src/features/orders/orders.payment.js";

test("Nequi: celular de 10 números que empieza por 3 (sin espacios ni guiones)", () => {
    const nequi = cleanDestination({ type: "nequi", name: "Nequi Flora", holder: "Flora Café SAS", number: "310 456-7890" });
    assert.equal(nequi.type, "NEQUI");
    assert.equal(nequi.number, "3104567890");
    assert.equal(nequi.bank, null);
    assert.throws(() => cleanDestination({ type: "NEQUI", name: "Nequi", holder: "Flora", number: "2104567890" }), { field: "number" });
    // Daviplata ya no es un tipo aparte: va como entidad de una llave Bre-B
    assert.throws(() => cleanDestination({ type: "DAVIPLATA", number: "3104567890" }), { field: "type" });
    assert.equal(cleanDestination({ type: "BREB", number: "3104567890", bank: "Daviplata" }).bank, "Daviplata");
});

test("llave Bre-B: números, correo o alfanumérica con @", () => {
    for (const key of ["3104567890", "0012345678", "flora@cafe.com", "@floracafe"]) {
        assert.equal(cleanDestination({ type: "BREB", name: "Llave", holder: "Flora", number: key }).number, key);
    }
    assert.throws(() => cleanDestination({ type: "BREB", name: "Llave", holder: "Flora", number: "flora cafe" }), { field: "number" });
});

test("cuenta bancaria: pide banco y tipo de cuenta", () => {
    const account = cleanDestination({ type: "CUENTA", name: "Ahorros", holder: "Flora", number: "123-456789-01", bank: "Bancolombia", accountType: "ahorros" });
    assert.equal(account.number, "12345678901");
    assert.equal(account.accountType, "AHORROS");
    // banco y tipo son opcionales, pero si ponen el tipo tiene que ser valido
    assert.equal(cleanDestination({ type: "CUENTA", number: "12345678901" }).bank, null);
    assert.throws(() => cleanDestination({ type: "CUENTA", number: "12345678901", accountType: "nomina" }), { field: "accountType" });
});

test("tipo, nombre y titular son obligatorios", () => {
    assert.throws(() => cleanDestination({ type: "PAYPAL", name: "x", holder: "y", number: "1" }), { field: "type" });
    assert.throws(() => cleanDestination({ type: "NEQUI", name: "N", holder: "Flora", number: "3104567890" }), { field: "name" });
    assert.throws(() => cleanDestination({ type: "NEQUI", holder: "Fl", number: "3104567890" }), { field: "holder" });
    // solo con el numero ya sirve: el nombre se arma solo
    const only = cleanDestination({ type: "NEQUI", number: "3104567890" });
    assert.equal(only.name, "Nequi ···7890");
    assert.equal(only.holder, "");
});

test("el QR que arma Flora lleva a quién, el número, el valor y la referencia", () => {
    const qr = destinationQrText({ type: "NEQUI", holder: "Flora Café", number: "3104567890" }, { amount: 26400, reference: "Orden 15" });
    assert.match(qr, /Pago a Flora Café/);
    assert.match(qr, /Nequi: 3104567890/);
    assert.match(qr, /Valor: \$26\.400/);
    assert.match(qr, /Referencia: Orden 15/);
});

test("el pago digital guarda el medio y la referencia; el efectivo no", () => {
    const paid = validatePayment(20000, { parts: [
        { method: "EFECTIVO", amount: 10000, received: 10000 },
        { method: "NEQUI_DAVIPLATA", amount: 10000, destinationId: "3", reference: " M12345 " },
    ] });
    assert.deepEqual(paid.parts.map((p) => [p.destinationId, p.reference]), [[null, null], [3, "M12345"]]);
    assert.throws(() => validatePayment(10000, { parts: [{ method: "TRANSFERENCIA", amount: 10000, destinationId: "abc" }] }), { field: "payment" });
    assert.throws(() => validatePayment(10000, { parts: [{ method: "TRANSFERENCIA", amount: 10000, reference: "<script>" }] }), { field: "payment" });
    assert.throws(() => validatePayment(10000, { parts: [{ method: "TRANSFERENCIA", amount: 10000, reference: "x".repeat(41) }] }), { field: "payment" });
});

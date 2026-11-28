// backend/src/features/orders/orders.payment.js
// reglas del pago y del descuento de inventario, sin base de datos (asi se pueden probar solas en las pruebas)

// formas de pago que recibe Flora
export const PAYMENT_METHODS = {
    EFECTIVO: "Efectivo",
    NEQUI_DAVIPLATA: "Nequi / Daviplata",
    TRANSFERENCIA: "Transferencia bancaria",
};

const paymentError = (message) => Object.assign(new Error(message), { status: 400, field: "payment" });

// revisa el pago de una orden y calcula el cambio (devuelta)
// en efectivo hay que decir cuanto entrego y no puede ser menos que el total; en los otros se toma el total exacto
export function validatePayment(total, payment = {}) {
    const method = String(payment.method ?? "");
    if (!PAYMENT_METHODS[method]) throw paymentError("Elige cómo pagó el cliente");

    if (method !== "EFECTIVO") return { method, received: total, change: 0 };

    const received = Number(payment.received);
    if (!Number.isInteger(received) || received <= 0) throw paymentError("Escribe cuánto dinero entregó el cliente");
    if (received < total) throw paymentError(`Faltan $${(total - received).toLocaleString("es-CO")} para completar el total`);
    return { method, received, change: received - total };
}

// reparte lo que hay que descontar de un producto entre sus lotes:
// primero los que vencen antes (para que no se pierdan) y solo lotes con existencias
// lots = [{ id, quantity, expiration }] ; needed = cuanto hay que sacar
// devuelve { takes: [{ id, take, left }], missing } (missing = lo que no alcanzo)
export function planDeduction(lots, needed) {
    const ordered = [...lots]
        .filter((lot) => Number(lot.quantity) > 0)
        .sort((a, b) => String(a.expiration).localeCompare(String(b.expiration)) || a.id - b.id);

    let pending = needed;
    const takes = [];
    for (const lot of ordered) {
        if (pending <= 0) break;
        const take = Math.min(Number(lot.quantity), pending);
        takes.push({ id: lot.id, take, left: Number(lot.quantity) - take });
        pending -= take;
    }
    return { takes, missing: Math.max(pending, 0) };
}

// resumen del cierre de caja a partir de las ordenes pagadas del dia
// orders = [{ total, method, received }]
export function summarizeCashClose(orders) {
    const byMethod = Object.fromEntries(Object.keys(PAYMENT_METHODS).map((method) => [method, { method, label: PAYMENT_METHODS[method], count: 0, total: 0 }]));
    let total = 0;
    let cashReceived = 0;
    for (const order of orders) {
        const entry = byMethod[order.method];
        if (!entry) continue;
        entry.count += 1;
        entry.total += Number(order.total);
        total += Number(order.total);
        if (order.method === "EFECTIVO") cashReceived += Number(order.received ?? order.total);
    }
    const cashTotal = byMethod.EFECTIVO.total;
    return {
        count: orders.length,
        total,
        byMethod: Object.values(byMethod),
        // en efectivo: lo que entregaron los clientes, lo que se devolvio y lo que debe quedar en la caja
        cash: { received: cashReceived, change: cashReceived - cashTotal, inDrawer: cashTotal },
    };
}

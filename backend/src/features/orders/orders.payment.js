// backend/src/features/orders/orders.payment.js
// reglas del pago y del descuento de inventario, sin base de datos (asi se pueden probar solas en las pruebas)

// formas de pago que recibe Flora
export const PAYMENT_METHODS = {
    EFECTIVO: "Efectivo",
    NEQUI_DAVIPLATA: "Nequi",
    TRANSFERENCIA: "Transferencia bancaria",
};

// maximo de partes en que se puede dividir una cuenta
export const MAX_PARTS = 8;

const paymentError = (message) => Object.assign(new Error(message), { status: 400, field: "payment" });
const money = (value) => `$${Number(value).toLocaleString("es-CO")}`;
const isWhole = (value) => Number.isInteger(value) && value >= 0;

// revisa el pago de una orden: descuento, propina y una o varias partes (cuenta dividida)
// subtotal = lo que suman los platillos
// payment = { discount, discountReason, tip, parts: [{ method, amount, received }] }
//   (tambien acepta la forma vieja { method, received }: una sola parte por todo)
// devuelve { subtotal, discount, discountReason, tip, total, parts, change, method, received }
export function validatePayment(subtotal, payment = {}) {
    const discount = Number(payment.discount ?? 0);
    const tip = Number(payment.tip ?? 0);
    const discountReason = String(payment.discountReason ?? "").trim();

    if (!isWhole(discount)) throw paymentError("El descuento debe ser un valor entero");
    if (discount > subtotal) throw paymentError("El descuento no puede ser mayor que la cuenta");
    if (discount > 0 && discountReason.length < 3) throw paymentError("Escribe el motivo del descuento o la cortesía");
    if (discountReason.length > 150) throw paymentError("El motivo del descuento puede tener máximo 150 caracteres");
    if (!isWhole(tip)) throw paymentError("La propina debe ser un valor entero");
    if (tip > subtotal) throw paymentError("La propina no puede ser mayor que la cuenta");

    const total = subtotal - discount + tip;

    // forma vieja: un solo metodo por el total
    const rawParts = Array.isArray(payment.parts)
        ? payment.parts
        : payment.method !== undefined
            ? [{ method: payment.method, amount: total, received: payment.received }]
            : [];

    // cortesia completa: no hay nada que cobrar
    if (total === 0) {
        if (rawParts.length) throw paymentError("Con cortesía completa no hay nada que cobrar");
        return { subtotal, discount, discountReason, tip, total, parts: [], change: 0, method: null, received: 0 };
    }

    if (!rawParts.length) throw paymentError("Elige cómo pagó el cliente");
    if (rawParts.length > MAX_PARTS) throw paymentError(`La cuenta se puede dividir en máximo ${MAX_PARTS} partes`);

    const parts = rawParts.map((part, index) => {
        const label = rawParts.length > 1 ? ` (parte ${index + 1})` : "";
        const method = String(part.method ?? "");
        if (!PAYMENT_METHODS[method]) throw paymentError(`Elige cómo pagó el cliente${label}`);

        const amount = Number(part.amount);
        if (!Number.isInteger(amount) || amount <= 0) throw paymentError(`Escribe cuánto se paga${label}`);

        // pago digital: a cual medio del negocio llego (opcional) y la referencia del comprobante
        if (method !== "EFECTIVO") {
            const destinationId = part.destinationId === undefined || part.destinationId === null || part.destinationId === "" ? null : Number(part.destinationId);
            if (destinationId !== null && (!Number.isInteger(destinationId) || destinationId <= 0)) throw paymentError(`El medio de pago no es válido${label}`);
            const reference = String(part.reference ?? "").trim();
            if (reference.length > 40) throw paymentError(`La referencia puede tener máximo 40 caracteres${label}`);
            if (reference && !/^[A-Za-z0-9 #._-]+$/.test(reference)) throw paymentError(`La referencia solo puede tener letras, números, espacios y # . _ -${label}`);
            // foto del comprobante (el nombre que devolvio /api/payments/receipts)
            const receipt = part.receipt ? String(part.receipt) : null;
            if (receipt && !/^\d{10,16}-\d{1,10}\.(jpg|jpeg|png|webp)$/.test(receipt)) throw paymentError(`La foto del comprobante no es válida${label}`);
            return { method, amount, received: amount, change: 0, destinationId, reference: reference || null, receipt };
        }

        const received = part.received === undefined || part.received === "" ? NaN : Number(part.received);
        if (!Number.isInteger(received) || received <= 0) throw paymentError(`Escribe cuánto dinero entregó el cliente${label}`);
        if (received < amount) throw paymentError(`Faltan ${money(amount - received)} para completar${label || " el total"}`);
        return { method, amount, received, change: received - amount, destinationId: null, reference: null, receipt: null };
    });

    const paid = parts.reduce((sum, part) => sum + part.amount, 0);
    if (paid < total) throw paymentError(`Faltan ${money(total - paid)} para completar el total`);
    if (paid > total) throw paymentError(`Las partes suman ${money(paid - total)} más que el total`);

    const methods = new Set(parts.map((part) => part.method));
    return {
        subtotal,
        discount,
        discountReason,
        tip,
        total,
        parts,
        change: parts.reduce((sum, part) => sum + part.change, 0),
        method: methods.size === 1 ? parts[0].method : "MIXTO",
        received: parts.reduce((sum, part) => sum + part.received, 0),
    };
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
// orders = [{ charged, tip, discount, parts: [{ method, amount, received }] }]
// (si una orden vieja no trae parts se toma { method, received, total })
export function summarizeCashClose(orders) {
    const byMethod = Object.fromEntries(Object.keys(PAYMENT_METHODS).map((method) => [method, { method, label: PAYMENT_METHODS[method], count: 0, total: 0 }]));
    let total = 0;
    let tips = 0;
    let discounts = 0;
    let courtesies = 0;
    let cashReceived = 0;

    for (const order of orders) {
        const parts = order.parts?.length
            ? order.parts
            : order.method && byMethod[order.method]
                ? [{ method: order.method, amount: Number(order.charged ?? order.total), received: Number(order.received ?? order.charged ?? order.total) }]
                : [];
        tips += Number(order.tip ?? 0);
        discounts += Number(order.discount ?? 0);
        if (!parts.length) courtesies += 1;

        for (const part of parts) {
            const entry = byMethod[part.method];
            if (!entry) continue;
            entry.count += 1;
            entry.total += Number(part.amount);
            total += Number(part.amount);
            if (part.method === "EFECTIVO") cashReceived += Number(part.received ?? part.amount);
        }
    }

    const cashTotal = byMethod.EFECTIVO.total;
    return {
        count: orders.length,
        total,
        tips,
        discounts,
        courtesies,
        byMethod: Object.values(byMethod),
        // en efectivo: lo que entregaron los clientes, lo que se devolvio y lo que debe quedar en la caja
        cash: { received: cashReceived, change: cashReceived - cashTotal, inDrawer: cashTotal },
    };
}

// arqueo: compara lo que deberia haber en el cajon con lo que se conto
export function cashCount(expected, counted) {
    const value = Number(counted);
    if (!Number.isInteger(value) || value < 0) throw Object.assign(new Error("Escribe cuánto dinero contaste en el cajón"), { status: 400, field: "counted" });
    const difference = value - Number(expected);
    return { expected: Number(expected), counted: value, difference, status: difference === 0 ? "cuadra" : difference > 0 ? "sobra" : "falta" };
}

// backend/src/features/payments/payments.rules.js
// reglas de los medios de pago (a donde llega la plata), sin base de datos para poder probarlas solas

// tipos de medio y a que forma de pago del cobro le sirven
export const DESTINATION_TYPES = {
    NEQUI: { label: "Nequi", methods: ["NEQUI_DAVIPLATA"] },
    BREB: { label: "Llave Bre-B", methods: ["NEQUI_DAVIPLATA", "TRANSFERENCIA"] },
    CUENTA: { label: "Cuenta bancaria", methods: ["TRANSFERENCIA"] },
};

const ACCOUNT_TYPES = ["AHORROS", "CORRIENTE"];

const fieldError = (message, field) => Object.assign(new Error(message), { status: 400, field });
const text = (value) => String(value ?? "").trim();

// llave Bre-B: celular, cedula o codigo de negocio (solo numeros), correo, o alfanumerica que empieza por @
const isBrebKey = (value) =>
    /^\d{5,10}$/.test(value) ||
    /^@[A-Za-z0-9._-]{3,20}$/.test(value) ||
    /^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,}$/.test(value);

// revisa y limpia lo que llega del formulario
export function cleanDestination(data = {}) {
    const type = text(data.type).toUpperCase();
    if (!DESTINATION_TYPES[type]) throw fieldError("Elige el tipo de medio de pago", "type");

    // nombre y titular son opcionales: lo unico necesario es el numero (o la llave) y si quieren el QR
    const holder = text(data.holder);
    if (holder && (holder.length < 3 || holder.length > 80)) throw fieldError("El titular debe tener entre 3 y 80 caracteres", "holder");

    // celulares y cuentas se guardan sin espacios ni guiones
    let number = text(data.number);
    if (type === "NEQUI") {
        number = number.replace(/[\s-]/g, "");
        if (!/^3\d{9}$/.test(number)) throw fieldError("El celular debe tener 10 números y empezar por 3", "number");
    } else if (type === "BREB") {
        if (!isBrebKey(number)) throw fieldError("La llave debe ser un celular, cédula o código de negocio (solo números), un correo o una llave que empiece por @", "number");
    } else {
        number = number.replace(/[\s-]/g, "");
        if (!/^\d{6,20}$/.test(number)) throw fieldError("El número de cuenta debe tener entre 6 y 20 números", "number");
    }

    // el banco (o en Bre-B la entidad donde esta la llave: Nequi, Daviplata, un banco...) ayuda al cliente, pero no es obligatorio
    let bank = null;
    let accountType = null;
    if (type === "CUENTA" || type === "BREB") {
        bank = text(data.bank) || null;
        if (bank && (bank.length < 3 || bank.length > 60)) throw fieldError("El banco debe tener entre 3 y 60 caracteres", "bank");
    }
    if (type === "CUENTA") {
        accountType = text(data.accountType).toUpperCase() || null;
        if (accountType && !ACCOUNT_TYPES.includes(accountType)) throw fieldError("Elige si la cuenta es de ahorros o corriente", "accountType");
    }

    // si no le ponen nombre se arma uno para reconocerlo: "Nequi ···7890"
    let name = text(data.name);
    if (!name) name = `${type === "CUENTA" && bank ? bank : DESTINATION_TYPES[type].label} ···${number.slice(-4)}`;
    if (name.length < 3 || name.length > 60) throw fieldError("El nombre debe tener entre 3 y 60 caracteres", "name");

    return { type, name, holder, number, bank, accountType };
}

// texto que lleva el QR que arma Flora cuando no hay foto del QR oficial:
// al escanearlo con la camara el cliente ve a donde pagar, cuanto y la referencia para copiarlos en su app
export function destinationQrText(destination, { amount, reference } = {}) {
    const lines = [destination.holder ? `Pago a ${destination.holder}` : `Pago a ${destination.name ?? "Flora"}`, `${DESTINATION_TYPES[destination.type]?.label ?? destination.type}: ${destination.number}`];
    if (destination.type === "BREB" && destination.bank) lines.push(`En ${destination.bank}`);
    if (destination.type === "CUENTA" && (destination.bank || destination.accountType)) {
        lines.push([destination.bank, destination.accountType && `cuenta de ${String(destination.accountType).toLowerCase()}`].filter(Boolean).join(" · "));
    }
    if (amount) lines.push(`Valor: $${Number(amount).toLocaleString("es-CO")}`);
    if (reference) lines.push(`Referencia: ${reference}`);
    return lines.join("\n");
}

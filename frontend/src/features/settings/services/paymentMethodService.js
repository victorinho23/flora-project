// src/features/settings/services/paymentMethodService.js
// medios de pago del negocio: a donde llega la plata por Nequi, llave Bre-B o transferencia
import { request, API_URL } from "@/features/config";

// tipos de medio, con lo que se pide en cada uno (Daviplata va como entidad de una llave Bre-B)
export const DESTINATION_TYPES = [
    { value: "NEQUI", label: "Nequi", numberLabel: "Celular de Nequi", placeholder: "Ej: 3104567890" },
    { value: "BREB", label: "Llave Bre-B", numberLabel: "Llave Bre-B", placeholder: "Celular, cédula, correo o @llave" },
    { value: "CUENTA", label: "Cuenta bancaria", numberLabel: "Número de cuenta", placeholder: "Solo números" },
];

// bancos de Colombia para la cuenta (los establecimientos bancarios mas usados)
export const BANKS = [
    "Bancolombia", "Banco de Bogotá", "Davivienda", "BBVA Colombia", "Banco de Occidente", "Banco Popular", "Banco AV Villas",
    "Banco Caja Social", "DAVIbank (antes Scotiabank Colpatria)", "Banco Agrario de Colombia", "Itaú", "Banco GNB Sudameris",
    "Banco Falabella", "Banco Pichincha", "Bancoomeva", "Banco Finandina", "Banco Serfinanza", "Banco Cooperativo Coopcentral",
    "Banco W", "Bancamía", "Banco Mundo Mujer", "Banco Contactar", "Mibanco", "Ban100", "Banco Unión", "Lulo Bank", "Citibank",
];

// donde puede estar una llave Bre-B: billeteras digitales y los mismos bancos
export const BREB_ENTITIES = ["Nequi", "Daviplata", "Nu", "Dale!", "Movii", "RappiPay", "Mercado Pago", "Bold", ...BANKS];

// opciones para el Select (la ultima deja escribir otra entidad)
export const OTHER_BANK = "__otro__";
export const bankOptions = (list) => [...list.map((name) => ({ value: name, label: name })), { value: OTHER_BANK, label: "Otro (escribirlo)" }];

export const typeLabel = (type) => DESTINATION_TYPES.find((t) => t.value === type)?.label ?? type;

// los activos (para el panel de cobro)
export const getActivePaymentMethods = () => request("/payments/methods");

// todos (para Configuracion)
export const getAllPaymentMethods = () => request("/payments/methods/all");

// arma el FormData con los datos y la foto del QR (si eligieron una)
const toForm = (data) => {
    const form = new FormData();
    ["type", "name", "holder", "number", "bank", "accountType"].forEach((key) => form.append(key, data[key] ?? ""));
    if (data.qrImage?.[0]) form.append("qrImage", data.qrImage[0]);
    if (data.removeQr) form.append("removeQr", "true");
    return form;
};

export const createPaymentMethod = (data) => request("/payments/methods", { method: "POST", body: toForm(data), isForm: true });

export const updatePaymentMethod = (id, data) => request(`/payments/methods/${id}`, { method: "PUT", body: toForm(data), isForm: true });

export const setPaymentMethodStatus = (id, isActive) => request(`/payments/methods/${id}/status`, { method: "PATCH", body: { isActive } });

// foto del comprobante que toma el mesero al cobrar por Nequi o transferencia; devuelve el nombre que se manda con el pago
export const uploadReceipt = (file) => {
    const form = new FormData();
    form.append("receipt", file);
    return request("/payments/receipts", { method: "POST", body: form, isForm: true });
};

// el comprobante no es publico: se pide con la sesion y se arma una url local para verlo
export async function receiptBlobUrl(name) {
    const token = sessionStorage.getItem("token");
    const response = await fetch(`${API_URL}/payments/receipts/${encodeURIComponent(name)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!response.ok) throw new Error("No se pudo abrir el comprobante");
    return URL.createObjectURL(await response.blob());
}

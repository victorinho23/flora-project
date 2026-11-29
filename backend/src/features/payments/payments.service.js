// backend/src/features/payments/payments.service.js
// medios de pago del negocio: a donde llega la plata por Nequi, llave Bre-B o transferencia

import fs from "fs";
import { paymentsRepository } from "./payments.repository.js";
import { cleanDestination, destinationQrText, DESTINATION_TYPES } from "./payments.rules.js";
import { imagePath, imageUrl, removeImage, receiptPath } from "../../config/upload.js";

const httpError = (status, message, field) => Object.assign(new Error(message), { status, field });

// lo que se manda al frontend: la foto del QR con su url completa y el texto del QR que arma Flora
const toDestination = (row) => ({
    ...row,
    typeLabel: DESTINATION_TYPES[row.type]?.label ?? row.type,
    methods: DESTINATION_TYPES[row.type]?.methods ?? [],
    qrImage: imageUrl(row.qrImage),
    qrText: destinationQrText(row),
});

export const paymentsService = {
    async getAll() {
        return (await paymentsRepository.getAll()).map(toDestination);
    },

    async getActive() {
        return (await paymentsRepository.getAll({ onlyActive: true })).map(toDestination);
    },

    async create(data, file) {
        try {
            const clean = cleanDestination(data);
            const saved = await paymentsRepository.create({ ...clean, qrImage: imagePath(file) });
            return saved;
        } catch (err) {
            // si los datos no sirven no se deja la foto suelta en el disco
            if (file) removeImage(imagePath(file));
            throw err;
        }
    },

    async update(id, data, file) {
        const current = await paymentsRepository.findById(id);
        if (!current) {
            if (file) removeImage(imagePath(file));
            throw httpError(404, "No se encontró el medio de pago");
        }
        let clean;
        try {
            clean = cleanDestination(data);
        } catch (err) {
            if (file) removeImage(imagePath(file));
            throw err;
        }
        // foto nueva: reemplaza la anterior; "removeQr" quita la que habia
        const removeQr = String(data.removeQr ?? "") === "true";
        const qrImage = file ? imagePath(file) : removeQr ? null : current.qrImage;
        await paymentsRepository.update(id, { ...clean, qrImage });
        if ((file || removeQr) && current.qrImage) removeImage(current.qrImage);
    },

    async updateStatus(id, isActive) {
        if (typeof isActive !== "boolean") throw httpError(400, "El estado debe ser verdadero o falso", "isActive");
        const done = await paymentsRepository.updateStatus(id, isActive);
        if (!done) throw httpError(404, "No se encontró el medio de pago");
    },

    // revisa los medios que llegan en un cobro: que existan, esten activos y sirvan para esa forma de pago
    async checkPaymentParts(parts) {
        const ids = [...new Set(parts.map((part) => part.destinationId).filter(Boolean))];
        const found = new Map((await paymentsRepository.findActiveByIds(ids)).map((row) => [row.id, row]));
        parts.forEach((part, index) => {
            // la foto que mandan tiene que estar guardada de verdad (la subio alguien con sesion)
            if (part.receipt && !fs.existsSync(receiptPath(part.receipt))) throw httpError(400, "La foto del comprobante no se subió bien, tómala otra vez", "payment");
            if (!part.destinationId) return;
            const destination = found.get(part.destinationId);
            const label = parts.length > 1 ? ` (parte ${index + 1})` : "";
            if (!destination) throw httpError(400, `El medio de pago elegido ya no está disponible${label}`, "payment");
            if (!DESTINATION_TYPES[destination.type].methods.includes(part.method)) {
                throw httpError(400, `${DESTINATION_TYPES[destination.type].label} no sirve para esa forma de pago${label}`, "payment");
            }
        });
    },
};

// backend/src/features/payments/payments.controller.js

import fs from "fs";
import { paymentsService } from "./payments.service.js";
import { RECEIPT_NAME, receiptPath } from "../../config/upload.js";

const sendError = (res, err) => {
    if (!err.status) console.error("ERROR BACKEND", err);
    res.status(err.status || 500).json({
        error: err.status ? err.message : "Error interno del servidor",
        field: err.field,
    });
};

export const paymentsController = {
    uploadReceipt(req, res) {
        if (!req.file) return res.status(400).json({ error: "Toma la foto del comprobante", field: "receipt" });
        res.status(201).json({ receipt: req.file.filename });
    },

    // el nombre se revisa con un patron fijo, asi no se puede pedir otro archivo del servidor
    viewReceipt(req, res) {
        const name = String(req.params.name || "");
        if (!RECEIPT_NAME.test(name) || !fs.existsSync(receiptPath(name))) return res.status(404).json({ error: "Comprobante no encontrado" });
        res.set("Cache-Control", "private, max-age=3600");
        res.sendFile(receiptPath(name));
    },

    async getAll(req, res) {
        try {
            res.json(await paymentsService.getAll());
        } catch (err) {
            sendError(res, err);
        }
    },

    async getActive(req, res) {
        try {
            res.json(await paymentsService.getActive());
        } catch (err) {
            sendError(res, err);
        }
    },

    async create(req, res) {
        try {
            const saved = await paymentsService.create(req.body, req.file);
            res.status(201).json({ message: "Medio de pago guardado", id: saved.id });
        } catch (err) {
            sendError(res, err);
        }
    },

    async update(req, res) {
        try {
            await paymentsService.update(Number(req.params.id), req.body, req.file);
            res.json({ message: "Medio de pago actualizado" });
        } catch (err) {
            sendError(res, err);
        }
    },

    async updateStatus(req, res) {
        try {
            await paymentsService.updateStatus(Number(req.params.id), req.body?.isActive);
            res.json({ message: "Estado actualizado" });
        } catch (err) {
            sendError(res, err);
        }
    },
};

// backend/src/features/orders/orders.controller.js

import { ordersService } from "./orders.service.js";

// 42P01 = no existe la tabla, 42703 = no existe la columna: pasa cuando falta correr una migracion
const MISSING_MIGRATION = ["42P01", "42703"];

const sendError = (res, err) => {
    if (MISSING_MIGRATION.includes(err.code)) {
        console.error("FALTA CORRER UNA MIGRACION", err.message);
        // el detalle tecnico queda en el log del servidor; a la persona le sale un mensaje normal
        console.error("FALTAN MIGRACIONES: corre las pendientes (hasta la 0048) y reinicia el backend");
        return res.status(500).json({ error: "Esta función no está disponible en este momento. Intenta de nuevo más tarde." });
    }
    console.error("ERROR BACKEND", err);
    res.status(err.status || 500).json({
        error: err.status ? err.message : "Error interno del servidor",
        field: err.field,
        activeOrderId: err.activeOrderId,
    });
};

export const ordersController = {
    async getAll(req, res) {
        try {
            res.json(await ordersService.getAll());
        } catch (err) {
            sendError(res, err);
        }
    },

    // plano de mesas: total de mesas del restaurante y las que tienen una orden abierta
    async getTables(req, res) {
        try {
            res.json(await ordersService.getTables());
        } catch (err) {
            sendError(res, err);
        }
    },

    // ordenes para el reporte, los filtros llegan en la url (req.query)
    async report(req, res) {
        try {
            res.json(await ordersService.getReport(req.query));
        } catch (err) {
            sendError(res, err);
        }
    },

    async getById(req, res) {
        try {
            res.json(await ordersService.getById(Number(req.params.id)));
        } catch (err) {
            sendError(res, err);
        }
    },

    async create(req, res) {
        try {
            const order = await ordersService.create(req.body, req.user.id);
            res.status(201).json({ message: "La orden fue creada correctamente", orderId: order.id });
        } catch (err) {
            sendError(res, err);
        }
    },

    async update(req, res) {
        try {
            await ordersService.update(Number(req.params.id), req.body, req.user.id);
            res.json({ message: "La orden fue actualizada correctamente" });
        } catch (err) {
            sendError(res, err);
        }
    },

    // cambia el estado de la orden (lista para entrega, pagada...)
    async changeStatus(req, res) {
        try {
            const result = await ordersService.changeStatus(Number(req.params.id), req.body, req.user.id);
            res.json({ message: "El estado de la orden fue actualizado", ...result });
        } catch (err) {
            sendError(res, err);
        }
    },

    // cierre de caja del dia
    async cashClose(req, res) {
        try {
            res.json(await ordersService.cashClose(req.query));
        } catch (err) {
            sendError(res, err);
        }
    },

    // arqueo del cierre de caja
    async saveCashCount(req, res) {
        try {
            const result = await ordersService.saveCashCount(req.body, req.user.id);
            res.status(201).json({ message: "Cierre de caja guardado", ...result });
        } catch (err) {
            sendError(res, err);
        }
    },

    async pendingCalls(req, res) {
        try {
            res.json(await ordersService.pendingCalls(req.user.id, req.query.busy === "1"));
        } catch (err) {
            sendError(res, err);
        }
    },

    async stock(req, res) {
        try {
            res.json(await ordersService.stock(req.query.exclude));
        } catch (err) {
            sendError(res, err);
        }
    },

    async acceptCall(req, res) {
        try {
            const call = await ordersService.acceptCall(Number(req.params.id), req.user.id);
            res.json({ message: "Vas para la mesa", call });
        } catch (err) {
            sendError(res, err);
        }
    },

    async attendCall(req, res) {
        try {
            await ordersService.attendCall(Number(req.params.id), req.user.id);
            res.json({ message: "Llamado atendido" });
        } catch (err) {
            sendError(res, err);
        }
    },

    async stats(req, res) {
        try {
            res.json(await ordersService.stats());
        } catch (err) {
            sendError(res, err);
        }
    },

    async cancel(req, res) {
        try {
            await ordersService.cancel(Number(req.params.id), req.body, req.user.id);
            res.json({ message: "La orden ha sido anulada correctamente" });
        } catch (err) {
            sendError(res, err);
        }
    },
};

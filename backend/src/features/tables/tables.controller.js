// backend/src/features/tables/tables.controller.js

import { tablesService } from "./tables.service.js";

// 42P01 = no existe la tabla, 42703 = no existe la columna: pasa cuando falta correr una migracion
const MISSING_MIGRATION = ["42P01", "42703"];

const sendError = (res, err) => {
    if (MISSING_MIGRATION.includes(err.code)) {
        console.error("FALTA CORRER UNA MIGRACION", err.message);
        // el detalle tecnico queda en el log del servidor; a la persona le sale un mensaje normal
        console.error("FALTAN MIGRACIONES: corre las pendientes (hasta la 0046) y reinicia el backend");
        return res.status(500).json({ error: "Esta función no está disponible en este momento. Intenta de nuevo más tarde." });
    }
    if (!err.status) console.error("ERROR BACKEND", err);
    res.status(err.status || 500).json({
        error: err.status ? err.message : "Error interno del servidor",
        field: err.field,
    });
};

export const tablesController = {
    async getAll(req, res) {
        try {
            res.json(await tablesService.getAll(req.query));
        } catch (err) {
            sendError(res, err);
        }
    },

    async create(req, res) {
        try {
            const id = await tablesService.create(req.body, req.user.id);
            res.status(201).json({ message: "Mesa creada", tableId: id });
        } catch (err) {
            sendError(res, err);
        }
    },

    async update(req, res) {
        try {
            await tablesService.update(Number(req.params.id), req.body, req.user.id);
            res.json({ message: "Mesa actualizada" });
        } catch (err) {
            sendError(res, err);
        }
    },

    async updateStatus(req, res) {
        try {
            await tablesService.updateStatus(Number(req.params.id), req.body, req.user.id);
            res.json({ message: "Estado de la mesa actualizado" });
        } catch (err) {
            sendError(res, err);
        }
    },


    async createMap(req, res) {
        try {
            const id = await tablesService.createMap(req.body, req.user.id);
            res.status(201).json({ message: "Piso creado", mapId: id });
        } catch (err) {
            sendError(res, err);
        }
    },

    async saveMap(req, res) {
        try {
            await tablesService.saveMap(Number(req.params.id), req.body, req.user.id);
            res.json({ message: "Mapa guardado" });
        } catch (err) {
            sendError(res, err);
        }
    },

    async removeMap(req, res) {
        try {
            await tablesService.removeMap(Number(req.params.id), req.user.id);
            res.json({ message: "Piso eliminado" });
        } catch (err) {
            sendError(res, err);
        }
    },

    async setOccupied(req, res) {
        try {
            await tablesService.setOccupied(Number(req.params.id), req.body);
            res.json({ message: req.body?.occupied ? "Mesa ocupada" : "Mesa libre" });
        } catch (err) {
            sendError(res, err);
        }
    },
};

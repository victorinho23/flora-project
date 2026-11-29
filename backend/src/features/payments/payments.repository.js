// backend/src/features/payments/payments.repository.js
// consultas de los medios de pago (tabla medio_pago, migracion 0046)

import { pool } from "../../config/db.js";

const COLUMNS = `
    id,
    tipo AS type,
    nombre AS name,
    titular AS holder,
    numero AS number,
    banco AS bank,
    tipo_cuenta AS "accountType",
    qr_imagen AS "qrImage",
    estado AS "isActive"`;

export const paymentsRepository = {
    // todos (para Configuracion) o solo los activos (para cobrar)
    async getAll({ onlyActive = false } = {}) {
        const result = await pool.query(
            `SELECT ${COLUMNS} FROM medio_pago ${onlyActive ? "WHERE estado = TRUE" : ""} ORDER BY estado DESC, id;`,
        );
        return result.rows;
    },

    async findById(id) {
        const result = await pool.query(`SELECT ${COLUMNS} FROM medio_pago WHERE id = $1;`, [id]);
        return result.rows[0] ?? null;
    },

    // los activos de una lista de ids (para revisar los medios que llegan en un cobro)
    async findActiveByIds(ids) {
        if (!ids.length) return [];
        const result = await pool.query(`SELECT ${COLUMNS} FROM medio_pago WHERE estado = TRUE AND id = ANY($1::int[]);`, [ids]);
        return result.rows;
    },

    async create(data) {
        const result = await pool.query(
            `INSERT INTO medio_pago (tipo, nombre, titular, numero, banco, tipo_cuenta, qr_imagen)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id;`,
            [data.type, data.name, data.holder, data.number, data.bank, data.accountType, data.qrImage],
        );
        return result.rows[0];
    },

    async update(id, data) {
        await pool.query(
            `UPDATE medio_pago
             SET tipo = $2, nombre = $3, titular = $4, numero = $5, banco = $6, tipo_cuenta = $7, qr_imagen = $8, actualizado = NOW()
             WHERE id = $1;`,
            [id, data.type, data.name, data.holder, data.number, data.bank, data.accountType, data.qrImage],
        );
    },

    async updateStatus(id, isActive) {
        const result = await pool.query(`UPDATE medio_pago SET estado = $2, actualizado = NOW() WHERE id = $1 RETURNING id;`, [id, isActive]);
        return result.rowCount > 0;
    },
};

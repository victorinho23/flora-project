// backend/src/features/orders/orders.repository.js
// consultas de las ordenes y sus platillos (orden_platillo)

import { pool } from "../../config/db.js";
import { planDeduction } from "./orders.payment.js";

// cada orden con su mesero, total y la lista de platillos
const ORDER_SELECT = `
    SELECT
        o.id,
        o.numero_mesa::TEXT AS "tableNumber",
        o.mesero_id::TEXT AS "waiterId",
        u.nombre AS waiter,
        o.estado AS status,
        COALESCE(o.observaciones, '') AS notes,
        TO_CHAR(o.fecha_creacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS "createdAt",
        -- pago (se llena al cobrar la orden)
        o.metodo_pago AS "paymentMethod",
        o.monto_recibido AS received,
        TO_CHAR(o.fecha_pago, 'YYYY-MM-DD"T"HH24:MI:SS') AS "paidAt",
        c.nombre AS cashier,
        o.propina AS tip,
        o.descuento AS discount,
        o.descuento_motivo AS "discountReason",
        -- las partes del pago (cuenta dividida); vacio si no se ha cobrado o fue cortesia completa
        COALESCE((SELECT JSON_AGG(JSON_BUILD_OBJECT('method', pg.metodo, 'amount', pg.monto, 'received', pg.recibido,
                                                    'destination', mp.nombre, 'reference', pg.referencia, 'receipt', pg.comprobante) ORDER BY pg.id)
                  FROM orden_pago pg LEFT JOIN medio_pago mp ON mp.id = pg.medio_pago_id
                  WHERE pg.orden_id = o.id), '[]') AS payments,
        -- lo que se cobro: platillos - descuento + propina
        (COALESCE(SUM(op.cantidad * op.precio_unitario), 0) - o.descuento + o.propina)::INTEGER AS charged,
        COALESCE(SUM(op.cantidad * op.precio_unitario), 0)::INTEGER AS total,
        COALESCE(SUM(op.cantidad), 0)::INTEGER AS quantity,
        COALESCE(STRING_AGG(p.nombre, ', ' ORDER BY p.nombre), '') AS product,
        COALESCE(
            JSON_AGG(
                JSON_BUILD_OBJECT(
                    'dishId', op.platillo_id::TEXT,
                    'dishName', p.nombre,
                    'price', op.precio_unitario,
                    'image', p.imagen,
                    'quantity', op.cantidad
                ) ORDER BY p.nombre
            ) FILTER (WHERE op.platillo_id IS NOT NULL),
            '[]'
        ) AS items
    FROM orden o
    INNER JOIN usuario u ON u.id = o.mesero_id
    LEFT JOIN usuario c ON c.id = o.cajero_id
    LEFT JOIN orden_platillo op ON op.orden_id = o.id
    LEFT JOIN platillo p ON p.id = op.platillo_id
`;

export const ordersRepository = {
    async getAll() {
        const query = `
            ${ORDER_SELECT}
            GROUP BY o.id, u.nombre, c.nombre
            ORDER BY o.fecha_creacion DESC;
        `;

        const result = await pool.query(query);
        return result.rows;
    },

    // ordenes para el reporte, los filtros ya llegan limpios desde el service
    async report({ ids, status, table, waiter, from, to }) {
        const conditions = [];
        const values = [];

        if (ids.length) {
            values.push(ids);
            conditions.push(`o.id = ANY($${values.length}::INT[])`);
        }

        if (status) {
            values.push(status);
            conditions.push(`o.estado = $${values.length}`);
        }

        if (table) {
            values.push(table);
            conditions.push(`o.numero_mesa = $${values.length}`);
        }

        if (waiter) {
            values.push(waiter);
            conditions.push(`o.mesero_id = $${values.length}`);
        }

        // desde el inicio del dia "from"
        if (from) {
            values.push(from);
            conditions.push(`o.fecha_creacion >= $${values.length}::DATE`);
        }

        // hasta el final del dia "to" (menor al dia siguiente)
        if (to) {
            values.push(to);
            conditions.push(`o.fecha_creacion < $${values.length}::DATE + 1`);
        }

        const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

        // el WHERE va antes del GROUP BY
        const query = `
            ${ORDER_SELECT}
            ${where}
            GROUP BY o.id, u.nombre, c.nombre
            ORDER BY o.fecha_creacion DESC;
        `;

        const result = await pool.query(query, values);
        return result.rows;
    },

    async findById(id) {
        const query = `
            ${ORDER_SELECT}
            WHERE o.id = $1
            GROUP BY o.id, u.nombre, c.nombre;
        `;

        const result = await pool.query(query, [id]);
        return result.rows[0];
    },

    // mesas ocupadas: solo las ordenes abiertas (usa el indice de mesa y estado)
    async getOpenTables() {
        const query = `
            SELECT
                o.id,
                o.numero_mesa::TEXT AS "tableNumber",
                o.estado AS status,
                u.nombre AS waiter,
                TO_CHAR(o.fecha_creacion, 'YYYY-MM-DD"T"HH24:MI:SS') AS "createdAt",
                COALESCE(SUM(op.cantidad * op.precio_unitario), 0)::INTEGER AS total
            FROM orden o
            INNER JOIN usuario u ON u.id = o.mesero_id
            LEFT JOIN orden_platillo op ON op.orden_id = o.id
            WHERE o.estado IN ('ACTIVA', 'LISTA_PARA_ENTREGA', 'ENTREGADA', 'CUENTA_PEDIDA')
            GROUP BY o.id, u.nombre
            ORDER BY o.numero_mesa;
        `;

        const result = await pool.query(query);
        return result.rows;
    },

    // una mesa solo puede tener una orden activa
    async findActiveByTable(tableNumber, excludeId = 0) {
        const query = `
            SELECT id
            FROM orden
            WHERE numero_mesa = $1
              AND estado IN ('ACTIVA', 'LISTA_PARA_ENTREGA', 'ENTREGADA', 'CUENTA_PEDIDA')
              AND id <> $2
            LIMIT 1;
        `;

        const result = await pool.query(query, [tableNumber, excludeId]);
        return result.rows[0];
    },

    // precio actual y estado de los platillos que se van a pedir
    async getDishes(dishIds) {
        const query = `
            SELECT id, nombre, precio, estado
            FROM platillo
            WHERE id = ANY($1::INT[]);
        `;

        const result = await pool.query(query, [dishIds]);
        return result.rows;
    },

    async isActiveWaiter(userId) {
        const query = `
            SELECT 1
            FROM usuario
            WHERE id = $1 AND estado = TRUE;
        `;

        const result = await pool.query(query, [userId]);
        return result.rowCount > 0;
    },

    // crea la orden y sus platillos en una sola transaccion
    async create({ waiterId, tableNumber, notes, items }) {
        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            const result = await client.query(
                `
                INSERT INTO orden (mesero_id, numero_mesa, observaciones)
                VALUES ($1, $2, $3)
                RETURNING id;
                `,
                [waiterId, tableNumber, notes],
            );

            const orderId = result.rows[0].id;

            for (const item of items) {
                await client.query(
                    `
                    INSERT INTO orden_platillo (orden_id, platillo_id, cantidad, precio_unitario)
                    VALUES ($1, $2, $3, $4);
                    `,
                    [orderId, item.dishId, item.quantity, item.price],
                );
            }

            await client.query("COMMIT");
            return { id: orderId };
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    },

    // agrega platillos a una orden que ya existe, si el platillo ya estaba suma la cantidad
    async addItems(orderId, { notes, items }) {
        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            for (const item of items) {
                await client.query(
                    `
                    INSERT INTO orden_platillo (orden_id, platillo_id, cantidad, precio_unitario)
                    VALUES ($1, $2, $3, $4)
                    ON CONFLICT (orden_id, platillo_id)
                    DO UPDATE SET cantidad = orden_platillo.cantidad + EXCLUDED.cantidad;
                    `,
                    [orderId, item.dishId, item.quantity, item.price],
                );
            }

            await client.query(
                `
                UPDATE orden
                SET observaciones = CASE WHEN $2 = '' THEN observaciones ELSE TRIM(BOTH ' · ' FROM CONCAT_WS(' · ', NULLIF(observaciones, ''), $2)) END,
                    fecha_actualizacion = NOW()
                WHERE id = $1;
                `,
                [orderId, notes ?? ""],
            );

            await client.query("COMMIT");
            return { id: orderId };
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    },

    // actualiza la orden y reemplaza sus platillos
    async update(orderId, { waiterId, tableNumber, notes, status, items }) {
        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            await client.query(
                `
                UPDATE orden
                SET mesero_id = $1,
                    numero_mesa = $2,
                    observaciones = $3,
                    estado = $4,
                    fecha_actualizacion = NOW()
                WHERE id = $5;
                `,
                [waiterId, tableNumber, notes, status, orderId],
            );

            await client.query(`DELETE FROM orden_platillo WHERE orden_id = $1`, [orderId]);

            for (const item of items) {
                await client.query(
                    `
                    INSERT INTO orden_platillo (orden_id, platillo_id, cantidad, precio_unitario)
                    VALUES ($1, $2, $3, $4);
                    `,
                    [orderId, item.dishId, item.quantity, item.price],
                );
            }

            await client.query("COMMIT");
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    },

    async updateStatus(orderId, status) {
        await pool.query(
            `UPDATE orden SET estado = $1, fecha_actualizacion = NOW() WHERE id = $2`,
            [status, orderId],
        );
    },

    // cobra la orden y descuenta del inventario lo que usan sus platillos (segun la receta de cada uno),
    // todo en una sola transaccion: si algo falla no queda ni pagada a medias ni el inventario descontado a medias.
    // devuelve los productos que no alcanzaron (shortages) para avisarle a quien cobra
    async pay(orderId, { method, received, cashierId, tip = 0, discount = 0, discountReason = null, parts = [] }) {
        const client = await pool.connect();
        try {
            await client.query("BEGIN");

            const updated = await client.query(
                `UPDATE orden
                 SET estado = 'PAGADA', metodo_pago = $2, monto_recibido = $3, fecha_pago = NOW(), cajero_id = $4,
                     propina = $5, descuento = $6, descuento_motivo = $7, fecha_actualizacion = NOW()
                 WHERE id = $1 AND estado <> 'PAGADA' AND estado <> 'CANCELADA'
                 RETURNING inventario_descontado;`,
                [orderId, method, received, cashierId, tip, discount, discountReason || null],
            );
            if (!updated.rowCount) {
                await client.query("ROLLBACK");
                return null;
            }

            // cada parte del pago queda en orden_pago (asi el cierre de caja sabe cuanto entro por cada medio)
            for (const part of parts) {
                await client.query(
                    `INSERT INTO orden_pago (orden_id, metodo, monto, recibido, medio_pago_id, referencia, comprobante) VALUES ($1, $2, $3, $4, $5, $6, $7);`,
                    [orderId, part.method, part.amount, part.received, part.destinationId ?? null, part.reference ?? null, part.receipt ?? null],
                );
            }

            const shortages = [];
            if (!updated.rows[0].inventario_descontado) {
                // cuanto se necesita de cada producto: cantidad de la receta x platillos pedidos
                const needs = await client.query(
                    `SELECT pr.producto_id AS "productId", p.nombre AS name, SUM(pr.cantidad * op.cantidad)::INTEGER AS needed
                     FROM orden_platillo op
                     INNER JOIN platillo_receta pr ON pr.platillo_id = op.platillo_id
                     INNER JOIN producto p ON p.id = pr.producto_id
                     WHERE op.orden_id = $1
                     GROUP BY pr.producto_id, p.nombre;`,
                    [orderId],
                );

                for (const need of needs.rows) {
                    // FOR UPDATE: si dos cajas cobran al tiempo, la segunda espera y no descuenta del mismo lote dos veces
                    const lots = await client.query(
                        `SELECT id, cantidad AS quantity, fecha_vencimiento AS expiration
                         FROM lote
                         WHERE producto_id = $1 AND cantidad > 0 AND estado = 'Disponible'
                         FOR UPDATE;`,
                        [need.productId],
                    );
                    const { takes, missing } = planDeduction(lots.rows.map((lot) => ({ ...lot, expiration: new Date(lot.expiration).toISOString() })), need.needed);
                    for (const take of takes) {
                        // el lote que queda en cero pasa a Agotado
                        await client.query(
                            `UPDATE lote SET cantidad = $2, estado = CASE WHEN $2 = 0 THEN 'Agotado' ELSE estado END WHERE id = $1;`,
                            [take.id, take.left],
                        );
                    }
                    if (missing > 0) shortages.push({ productId: need.productId, name: need.name, missing });
                }

                await client.query(`UPDATE orden SET inventario_descontado = TRUE WHERE id = $1;`, [orderId]);
            }

            await client.query("COMMIT");
            return { shortages };
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    },

    // ordenes pagadas en un dia (para el cierre de caja), con su total y como se pagaron
    async paidOn(date) {
        const result = await pool.query(
            `SELECT o.id, o.numero_mesa AS "tableNumber", u.nombre AS waiter, c.nombre AS cashier,
                    o.metodo_pago AS method, o.monto_recibido AS received, o.propina AS tip, o.descuento AS discount,
                    TO_CHAR(o.fecha_pago, 'YYYY-MM-DD"T"HH24:MI:SS') AS "paidAt",
                    COALESCE((SELECT SUM(op.cantidad * op.precio_unitario) FROM orden_platillo op WHERE op.orden_id = o.id), 0)::INTEGER AS total,
                    (COALESCE((SELECT SUM(op.cantidad * op.precio_unitario) FROM orden_platillo op WHERE op.orden_id = o.id), 0) - o.descuento + o.propina)::INTEGER AS charged,
                    COALESCE((SELECT JSON_AGG(JSON_BUILD_OBJECT('method', pg.metodo, 'amount', pg.monto, 'received', pg.recibido) ORDER BY pg.id)
                              FROM orden_pago pg WHERE pg.orden_id = o.id), '[]') AS parts
             FROM orden o
             INNER JOIN usuario u ON u.id = o.mesero_id
             LEFT JOIN usuario c ON c.id = o.cajero_id
             WHERE o.estado = 'PAGADA' AND o.fecha_pago::DATE = $1::DATE
             ORDER BY o.fecha_pago;`,
            [date],
        );
        return result.rows;
    },

    // arqueos guardados de un dia (puede haber varios si se cerro mas de una vez, ej: por turnos)
    async cashCountsOn(date) {
        const result = await pool.query(
            `SELECT cc.id, cc.esperado AS expected, cc.contado AS counted, cc.diferencia AS difference, cc.total_ventas AS "salesTotal",
                    cc.observacion AS notes, u.nombre AS "user", TO_CHAR(cc.creado, 'YYYY-MM-DD"T"HH24:MI:SS') AS "createdAt"
             FROM cierre_caja cc
             INNER JOIN usuario u ON u.id = cc.usuario_id
             WHERE cc.fecha = $1::DATE
             ORDER BY cc.creado DESC;`,
            [date],
        );
        return result.rows;
    },

    async saveCashCount({ date, expected, counted, difference, salesTotal, notes, userId }) {
        const result = await pool.query(
            `INSERT INTO cierre_caja (fecha, esperado, contado, diferencia, total_ventas, observacion, usuario_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id;`,
            [date, expected, counted, difference, salesTotal, notes || null, userId],
        );
        return result.rows[0];
    },

    // numeros para el tablero del inicio: ventas de hoy y la semana, platos mas vendidos y horas pico (ultimos 30 dias)
    async stats() {
        const charged = `(COALESCE((SELECT SUM(op.cantidad * op.precio_unitario) FROM orden_platillo op WHERE op.orden_id = o.id), 0) - o.descuento + o.propina)`;
        const [today, week, days, top, hours, open] = await Promise.all([
            pool.query(`SELECT COUNT(*)::INTEGER AS orders, COALESCE(SUM(${charged}), 0)::INTEGER AS total FROM orden o WHERE o.estado = 'PAGADA' AND o.fecha_pago::DATE = CURRENT_DATE;`),
            pool.query(`SELECT COUNT(*)::INTEGER AS orders, COALESCE(SUM(${charged}), 0)::INTEGER AS total FROM orden o WHERE o.estado = 'PAGADA' AND o.fecha_pago >= CURRENT_DATE - INTERVAL '6 days';`),
            pool.query(
                `SELECT TO_CHAR(d, 'YYYY-MM-DD') AS day,
                        COALESCE((SELECT SUM(${charged}) FROM orden o WHERE o.estado = 'PAGADA' AND o.fecha_pago::DATE = d::DATE), 0)::INTEGER AS total
                 FROM generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, INTERVAL '1 day') d ORDER BY d;`,
            ),
            pool.query(
                `SELECT p.nombre AS name, SUM(op.cantidad)::INTEGER AS quantity
                 FROM orden_platillo op
                 INNER JOIN orden o ON o.id = op.orden_id
                 INNER JOIN platillo p ON p.id = op.platillo_id
                 WHERE o.estado = 'PAGADA' AND o.fecha_pago >= CURRENT_DATE - INTERVAL '29 days'
                 GROUP BY p.nombre ORDER BY quantity DESC, p.nombre LIMIT 5;`,
            ),
            pool.query(
                `SELECT EXTRACT(HOUR FROM o.fecha_creacion)::INTEGER AS hour, COUNT(*)::INTEGER AS orders
                 FROM orden o
                 WHERE o.estado <> 'CANCELADA' AND o.fecha_creacion >= CURRENT_DATE - INTERVAL '29 days'
                 GROUP BY hour ORDER BY hour;`,
            ),
            pool.query(`SELECT COUNT(*)::INTEGER AS open FROM orden WHERE estado NOT IN ('PAGADA', 'CANCELADA');`),
        ]);
        return {
            today: today.rows[0],
            week: week.rows[0],
            days: days.rows,
            topDishes: top.rows,
            hours: hours.rows,
            openOrders: open.rows[0].open,
        };
    },

    // ===== cuanto alcanza el inventario =====
    // lo que queda de cada producto (lotes disponibles y sin vencer) menos lo que piden las ordenes abiertas
    // (el inventario se descuenta al cobrar, por eso lo pedido y sin cobrar se resta aqui); exceptId = la orden que se edita
    async stockForOrders(exceptId = null) {
        const result = await pool.query(
            `SELECT p.id AS "productId", p.nombre AS name,
                    (COALESCE((SELECT SUM(l.cantidad) FROM lote l WHERE l.producto_id = p.id AND l.estado = 'Disponible' AND l.fecha_vencimiento >= CURRENT_DATE), 0)
                     - COALESCE((SELECT SUM(pr.cantidad * op.cantidad) FROM orden_platillo op
                                 INNER JOIN orden o ON o.id = op.orden_id
                                 INNER JOIN platillo_receta pr ON pr.platillo_id = op.platillo_id
                                 WHERE pr.producto_id = p.id AND o.estado IN ('ACTIVA', 'LISTA_PARA_ENTREGA', 'ENTREGADA', 'CUENTA_PEDIDA')
                                   AND NOT COALESCE(o.inventario_descontado, FALSE) AND ($1::INTEGER IS NULL OR o.id <> $1)), 0))::INTEGER AS available
             FROM producto p
             WHERE EXISTS (SELECT 1 FROM platillo_receta pr WHERE pr.producto_id = p.id);`,
            [exceptId],
        );
        const recipes = await pool.query(`SELECT platillo_id AS "dishId", producto_id AS "productId", cantidad AS quantity FROM platillo_receta;`);
        const stock = {};
        for (const row of result.rows) stock[row.productId] = { name: row.name, available: row.available };
        const byDish = {};
        for (const row of recipes.rows) (byDish[row.dishId] ??= []).push({ productId: row.productId, quantity: row.quantity });
        return { stock, recipes: byDish };
    },

    // ===== llamados desde la carta del QR =====
    // todos los llamados sin resolver, con a quien le llego y quien le dio "Atender"
    async pendingCalls() {
        const result = await pool.query(
            `SELECT l.id, l.mesa_numero AS "tableNumber", l.tipo AS type, TO_CHAR(l.creado, 'YYYY-MM-DD"T"HH24:MI:SS') AS "createdAt",
                    l.asignado_a AS "assignedToId", ua.nombre AS "assignedTo",
                    l.aceptado_por AS "acceptedById", uc.nombre AS "acceptedBy",
                    -- mesero de la orden abierta de esa mesa (si hay)
                    (SELECT u.nombre FROM orden o INNER JOIN usuario u ON u.id = o.mesero_id
                     WHERE o.numero_mesa = l.mesa_numero AND o.estado IN ('ACTIVA', 'LISTA_PARA_ENTREGA', 'ENTREGADA', 'CUENTA_PEDIDA')
                     ORDER BY o.fecha_creacion DESC LIMIT 1) AS waiter
             FROM llamado_mesa l
             LEFT JOIN usuario ua ON ua.id = l.asignado_a
             LEFT JOIN usuario uc ON uc.id = l.aceptado_por
             WHERE l.atendido_en IS NULL AND l.creado >= NOW() - INTERVAL '3 hours'
             ORDER BY l.creado;`,
        );
        return result.rows;
    },

    // es mesero si esta en el grupo Mesero (el administrador y el superusuario ven todos los llamados)
    async isWaiter(userId) {
        const result = await pool.query(
            `SELECT 1 FROM usuario u
             INNER JOIN user_groups ug ON ug.user_id = u.id
             INNER JOIN groups g ON g.group_id = ug.group_id
             WHERE u.id = $1 AND u.estado = TRUE AND g.is_active = TRUE AND g.group_name = 'Mesero' AND NOT COALESCE(u.is_superuser, FALSE)
             LIMIT 1;`,
            [userId],
        );
        return result.rowCount > 0;
    },

    // cada vez que la app del mesero pregunta por llamados queda como conectado;
    // si esta tomando un pedido queda ocupado un ratico (se renueva mientras siga en esa pantalla)
    async touchPresence(userId, busy) {
        await pool.query(
            `INSERT INTO mesero_estado (usuario_id, ultima_conexion, ocupado_hasta)
             VALUES ($1, NOW(), CASE WHEN $2 THEN NOW() + INTERVAL '25 seconds' END)
             ON CONFLICT (usuario_id) DO UPDATE SET ultima_conexion = NOW(),
                ocupado_hasta = CASE WHEN $2 THEN NOW() + INTERVAL '25 seconds' ELSE NULL END;`,
            [userId, Boolean(busy)],
        );
    },

    // meseros disponibles: conectados hace menos de 20 s, sin tomar pedido y sin otra mesa aceptada pendiente
    async availableWaiters(db = pool) {
        const result = await db.query(
            `SELECT u.id, (SELECT MAX(asignado_en) FROM llamado_mesa WHERE asignado_a = u.id) AS "lastAssignedAt"
             FROM usuario u
             INNER JOIN user_groups ug ON ug.user_id = u.id
             INNER JOIN groups g ON g.group_id = ug.group_id AND g.is_active = TRUE AND g.group_name = 'Mesero'
             INNER JOIN mesero_estado me ON me.usuario_id = u.id
             WHERE u.estado = TRUE AND NOT COALESCE(u.is_superuser, FALSE)
               AND me.ultima_conexion >= NOW() - INTERVAL '20 seconds'
               AND (me.ocupado_hasta IS NULL OR me.ocupado_hasta < NOW())
               AND NOT EXISTS (
                   SELECT 1 FROM llamado_mesa l WHERE l.aceptado_por = u.id AND l.atendido_en IS NULL
                   AND l.aceptado_en >= NOW() - INTERVAL '15 minutes'
               );`,
        );
        return result.rows;
    },

    // como esta el mesero ahora: disponible, tomando un pedido o atendiendo una mesa
    async waiterStatus(userId) {
        const result = await pool.query(
            `SELECT (me.ocupado_hasta IS NOT NULL AND me.ocupado_hasta >= NOW()) AS busy,
                    (SELECT l.mesa_numero FROM llamado_mesa l WHERE l.aceptado_por = $1 AND l.atendido_en IS NULL
                     AND l.aceptado_en >= NOW() - INTERVAL '15 minutes' ORDER BY l.aceptado_en DESC LIMIT 1) AS "attendingTable"
             FROM (SELECT $1::INTEGER AS id) x LEFT JOIN mesero_estado me ON me.usuario_id = x.id;`,
            [userId],
        );
        const row = result.rows[0] || {};
        if (row.attendingTable) return { status: "ATENDIENDO", table: row.attendingTable };
        if (row.busy) return { status: "TOMANDO_PEDIDO", table: null };
        return { status: "DISPONIBLE", table: null };
    },

    // reparte los llamados sin aceptar; con candado para que dos meseros preguntando a la vez no los repartan doble
    async rebalanceCalls(plan) {
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            const lock = await client.query("SELECT pg_try_advisory_xact_lock(4547) AS ok;");
            if (!lock.rows[0].ok) {
                await client.query("ROLLBACK");
                return;
            }
            // el aviso de "pedido listo" no se reparte: es del mesero de esa orden
            const pending = await client.query(
                `SELECT id, asignado_a AS "assignedTo", asignado_en AS "assignedAt" FROM llamado_mesa
                 WHERE atendido_en IS NULL AND aceptado_por IS NULL AND tipo <> 'LISTO' AND creado >= NOW() - INTERVAL '3 hours'
                 ORDER BY creado;`,
            );
            if (pending.rowCount) {
                const available = await this.availableWaiters(client);
                const now = (await client.query("SELECT NOW() AS now;")).rows[0].now;
                for (const change of plan(pending.rows, available, now)) {
                    await client.query(
                        `UPDATE llamado_mesa SET asignado_a = $2, asignado_en = CASE WHEN $2::INTEGER IS NULL THEN NULL ELSE NOW() END
                         WHERE id = $1 AND aceptado_por IS NULL AND atendido_en IS NULL;`,
                        [change.id, change.to],
                    );
                }
            }
            await client.query("COMMIT");
        } catch (err) {
            await client.query("ROLLBACK").catch(() => {});
            throw err;
        } finally {
            client.release();
        }
    },

    // "Atender": el primero que le da se queda con la mesa; si otro ya la tenia se devuelve quien
    async acceptCall(id, userId) {
        const result = await pool.query(
            `UPDATE llamado_mesa SET aceptado_por = $2, aceptado_en = NOW()
             WHERE id = $1 AND atendido_en IS NULL AND (aceptado_por IS NULL OR aceptado_por = $2)
             RETURNING id, mesa_numero AS "tableNumber", tipo AS type;`,
            [id, userId],
        );
        if (result.rowCount) return { ok: true, call: result.rows[0] };
        const other = await pool.query(
            `SELECT u.nombre AS name, l.atendido_en IS NOT NULL AS done FROM llamado_mesa l LEFT JOIN usuario u ON u.id = l.aceptado_por WHERE l.id = $1;`,
            [id],
        );
        return { ok: false, by: other.rows[0]?.name || null, done: other.rows[0]?.done ?? true };
    },

    // si ya hay un llamado igual sin atender de hace menos de 2 minutos no se repite (asi no llenan de avisos)
    async createCall(tableNumber, type) {
        const recent = await pool.query(
            `SELECT id FROM llamado_mesa
             WHERE mesa_numero = $1 AND tipo = $2 AND atendido_en IS NULL AND creado >= NOW() - INTERVAL '2 minutes'
             LIMIT 1;`,
            [tableNumber, type],
        );
        if (recent.rowCount) return { id: recent.rows[0].id, repeated: true };
        const result = await pool.query(`INSERT INTO llamado_mesa (mesa_numero, tipo) VALUES ($1, $2) RETURNING id;`, [tableNumber, type]);
        return { id: result.rows[0].id, repeated: false };
    },

    // la cocina marco la comanda como lista: le llega el aviso al mesero de la orden (si no habia uno igual pendiente)
    async notifyReady(tableNumber, waiterId) {
        await pool.query(
            `INSERT INTO llamado_mesa (mesa_numero, tipo, asignado_a, asignado_en)
             SELECT $1, 'LISTO', $2, NOW()
             WHERE NOT EXISTS (SELECT 1 FROM llamado_mesa WHERE mesa_numero = $1 AND tipo = 'LISTO' AND atendido_en IS NULL);`,
            [tableNumber, waiterId],
        );
    },

    // ya se entrego (o se cobro, o volvio a cocina): el aviso de pedido listo de esa mesa se cierra solo
    async resolveReady(tableNumber) {
        await pool.query(`UPDATE llamado_mesa SET atendido_en = NOW() WHERE mesa_numero = $1 AND tipo = 'LISTO' AND atendido_en IS NULL;`, [tableNumber]);
    },

    // la mesa pidio la cuenta desde la carta: solo cambia si el pedido ya estaba entregado
    async markBillRequested(tableNumber) {
        await pool.query(`UPDATE orden SET estado = 'CUENTA_PEDIDA', fecha_actualizacion = NOW() WHERE numero_mesa = $1 AND estado = 'ENTREGADA';`, [tableNumber]);
    },

    async attendCall(id, userId) {
        const result = await pool.query(
            `UPDATE llamado_mesa SET atendido_por = $2, atendido_en = NOW() WHERE id = $1 AND atendido_en IS NULL RETURNING id;`,
            [id, userId],
        );
        return result.rowCount > 0;
    },
};


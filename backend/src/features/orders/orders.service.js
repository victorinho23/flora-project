// backend/src/features/orders/orders.service.js

import { ordersRepository } from "./orders.repository.js";
import { changesRepository } from "../changes/changes.repository.js";
import { tablesService } from "../tables/tables.service.js";
import { tablesRepository } from "../tables/tables.repository.js";
import { accessService } from "../access/access.service.js";
import { imageUrl } from "../../config/upload.js";
import { parseIds, parseOption, parseNumber, parseDate } from "../../config/reportFilters.js";
import { validatePayment, summarizeCashClose, cashCount } from "./orders.payment.js";
import { paymentsService } from "../payments/payments.service.js";
import { planAssignments, visibleFor } from "./orders.calls.js";
import { checkItems } from "./orders.stock.js";

const STATUSES = ["ACTIVA", "LISTA_PARA_ENTREGA", "ENTREGADA", "CUENTA_PEDIDA", "PAGADA", "CANCELADA"];


// si dos meseros abren la misma mesa al mismo tiempo, la base rechaza la segunda (indice unico 0028)
const isTableTaken = (error) => error.code === "23505" && error.constraint === "ux_orden_mesa_abierta";

const httpError = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });

// arma la url de la imagen de cada platillo y deja customer vacio (no se guarda cliente)
const toOrder = (row) => row && {
    ...row,
    customer: "",
    items: row.items.map((item) => ({ ...item, image: imageUrl(item.image) })),
};

// revisa mesa y platillos, y toma el precio actual de cada platillo desde la base
const prepareItems = async (rawItems = []) => {
    const grouped = new Map();
    for (const item of rawItems) {
        const dishId = Number(item.dishId);
        const quantity = Number(item.quantity);
        if (!dishId || !Number.isInteger(quantity) || quantity < 1) {
            throw httpError(400, "Hay platillos con cantidad no valida", { field: "items" });
        }
        grouped.set(dishId, (grouped.get(dishId) ?? 0) + quantity);
    }

    if (!grouped.size) throw httpError(400, "Debe agregar al menos un platillo a la orden", { field: "items" });

    // los platillos quedan en un Map por id, asi cada busqueda es directa y no recorre toda la lista
    const dishes = new Map((await ordersRepository.getDishes([...grouped.keys()])).map((d) => [d.id, d]));

    return [...grouped.entries()].map(([dishId, quantity]) => {
        const dish = dishes.get(dishId);
        if (!dish) throw httpError(400, "Uno de los platillos ya no existe", { field: "items" });
        return { dishId, quantity, price: dish.precio, active: dish.estado, name: dish.nombre };
    });
};

// a que estado puede pasar una orden desde el estado en que esta
// ACTIVA = en cocina, LISTA_PARA_ENTREGA = la comanda salio, ENTREGADA = la mesa ya tiene su pedido,
// CUENTA_PEDIDA = pidio la cuenta, PAGADA = mesa cerrada
// se puede devolver un paso (ej. a la mesa le falto algo y vuelve a cocina)
const NEXT_STATUS = {
    ACTIVA: ["LISTA_PARA_ENTREGA"],
    LISTA_PARA_ENTREGA: ["ACTIVA", "ENTREGADA", "PAGADA"],
    ENTREGADA: ["ACTIVA", "CUENTA_PEDIDA", "PAGADA"],
    CUENTA_PEDIDA: ["ENTREGADA", "PAGADA"],
    PAGADA: [],
    CANCELADA: [],
};

// la mesa tiene que existir en Configuracion y estar activa
// (currentTable = la mesa que ya tenia la orden, esa se acepta aunque la hayan desactivado despues)
const parseTable = async (value, currentTable = null) => {
    const tableNumber = Number(value);
    if (!Number.isInteger(tableNumber) || tableNumber < 1) {
        throw httpError(400, "Elige la mesa en el plano", { field: "tableNumber" });
    }
    const table = await tablesRepository.findByNumber(tableNumber);
    if (!table) throw httpError(400, `La mesa ${tableNumber} no existe`, { field: "tableNumber" });
    if (!table.active && tableNumber !== currentTable) throw httpError(400, `La mesa ${tableNumber} está desactivada`, { field: "tableNumber" });
    return tableNumber;
};

// no deja pedir mas de lo que alcanza el inventario (solo los platillos que tienen receta)
async function ensureStock(items, exceptId = null, previous = []) {
    const { stock, recipes } = await ordersRepository.stockForOrders(exceptId);
    const names = Object.fromEntries(items.map((item) => [item.dishId, item.name]));
    const simple = (list) => list.map((item) => ({ dishId: item.dishId, quantity: Number(item.quantity) }));
    const result = checkItems(simple(items), recipes, stock, names, simple(previous));
    if (!result.ok) throw httpError(409, result.message, { field: "items", dishId: result.dishId, max: result.max });
}

export const ordersService = {
    // lo que alcanza el inventario: para que la pantalla de la orden no deje agregar de mas
    async stock(exceptId) {
        return ordersRepository.stockForOrders(exceptId ? Number(exceptId) : null);
    },

    async getAll() {
        const orders = await ordersRepository.getAll();
        return orders.map(toOrder);
    },

    // reporte: ?ids=1,2  ?status=PAGADA  ?table=3  ?waiter=5  ?from=2026-11-01  ?to=2026-11-30
    async getReport(query) {
        const filters = {
            ids: parseIds(query.ids),
            status: parseOption(query.status, STATUSES, "El estado"),
            table: parseNumber(query.table, "La mesa"),
            waiter: parseNumber(query.waiter, "El mesero"),
            from: parseDate(query.from, "La fecha inicial"),
            to: parseDate(query.to, "La fecha final"),
        };

        if (filters.from && filters.to && filters.from > filters.to) {
            throw httpError(400, "La fecha inicial debe ser anterior a la final");
        }

        const orders = await ordersRepository.report(filters);
        return orders.map(toOrder);
    },

    // plano de mesas para todos los meseros (sale de la base, asi todos ven lo mismo)
    async getTables() {
        // tables = mesas activas con su zona y capacidad (las crea el administrador en Configuracion)
        // maps = los pisos del mapa del restaurante, para que el mesero vea donde queda cada mesa
        const tables = await tablesRepository.getAll(true);
        return { total: tables.length, tables, open: await ordersRepository.getOpenTables(), maps: await tablesService.getMaps() };
    },

    async getById(id) {
        const order = await ordersRepository.findById(id);
        if (!order) throw httpError(404, "No se encontro la orden solicitada");
        return toOrder(order);
    },

    // el mesero es el usuario que tiene la sesion abierta
    async create(data, waiterId) {
        const tableNumber = await parseTable(data.tableNumber);
        const items = await prepareItems(data.items);

        const inactive = items.find((item) => !item.active);
        if (inactive) throw httpError(400, `${inactive.name} está inhabilitado y no se puede pedir`, { field: "items" });

        await ensureStock(items);

        const notes = data.notes?.trim() || "";
        const active = await ordersRepository.findActiveByTable(tableNumber);

        // mesa ocupada: no se puede abrir otra orden hasta que la que tiene se pague o se anule
        // (los platillos que falten se agregan editando la orden de esa mesa)
        if (active) {
            throw httpError(409, `La mesa ${tableNumber} está ocupada con la orden #${active.id}`, { field: "tableNumber", activeOrderId: active.id });
        }

        try {
            const created = await ordersRepository.create({ waiterId, tableNumber, notes: notes || null, items });
            // la mesa ya tiene pedido: deja de estar "ocupada sin pedir"
            await tablesRepository.setOccupiedByNumber(tableNumber, false);
            return created;
        } catch (error) {
            if (isTableTaken(error)) throw httpError(409, `La mesa ${tableNumber} se acaba de ocupar, elige otra`, { field: "tableNumber" });
            throw error;
        }
    },

    async update(id, data, userId) {
        const current = await ordersRepository.findById(id);
        if (!current) throw httpError(404, "No se encontro la orden solicitada");

        if (current.status === "PAGADA" || current.status === "CANCELADA") {
            throw httpError(400, "Esta orden ya está cerrada y no puede modificarse");
        }

        const tableNumber = await parseTable(data.tableNumber, Number(current.tableNumber ?? current.numero_mesa));
        const status = STATUSES.includes(data.status) ? data.status : current.status;
        // cobrar va por "Registrar pago" (pide como pago y descuenta el inventario), no editando la orden
        if (status === "PAGADA") throw httpError(400, "Para cobrar la orden usa el botón Registrar pago", { field: "status" });
        // la orden sigue a nombre de quien la abrio; solo con el permiso de asignar mesero se puede cambiar
        const canAssign = await accessService.hasPermission(userId, "ordenes_asignar_mesero");
        const waiterId = canAssign ? Number(data.waiterId) : Number(current.waiterId);

        if (canAssign && (!waiterId || !(await ordersRepository.isActiveWaiter(waiterId)))) {
            throw httpError(400, "Debe seleccionar el mesero responsable", { field: "waiterName" });
        }

        if (await ordersRepository.findActiveByTable(tableNumber, id)) {
            throw httpError(409, `La mesa ${tableNumber} ya tiene otra orden activa`, { field: "tableNumber" });
        }

        const items = await prepareItems(data.items);
        // se revisa contra el inventario sin contar lo que ya tenia esta misma orden
        await ensureStock(items, id, current.items ?? []);

        try {
            await ordersRepository.update(id, {
                waiterId,
                tableNumber,
                notes: data.notes?.trim() || null,
                status,
                items,
            });
        } catch (error) {
            if (isTableTaken(error)) throw httpError(409, `La mesa ${tableNumber} ya tiene otra orden activa`, { field: "tableNumber" });
            throw error;
        }
    },

    // mueve la orden por el flujo de la comanda: cocina -> lista para entregar -> pagada
    // al pasar a PAGADA llega payment = { method, received } y devuelve el cambio y los productos que no alcanzaron
    async changeStatus(id, { status, payment } = {}, currentUserId) {
        const current = await ordersRepository.findById(id);
        if (!current) throw httpError(404, "No se encontro la orden solicitada");

        if (!NEXT_STATUS[current.status]?.includes(status)) {
            throw httpError(400, "La orden no puede pasar a ese estado", { field: "status" });
        }

        let result = {};
        if (status === "PAGADA") {
            const checked = validatePayment(Number(current.total), payment);
            // los medios del negocio (Nequi, cuenta...) tienen que existir, estar activos y servir para esa forma de pago
            await paymentsService.checkPaymentParts(checked.parts);
            // descuentos y cortesias solo con su permiso (el admin lo tiene por el grupo)
            if (checked.discount > 0 && !(await accessService.hasPermission(currentUserId, "ordenes_descuento"))) {
                throw httpError(403, "No tienes permiso para aplicar descuentos o cortesías", { field: "payment" });
            }
            const paid = await ordersRepository.pay(id, { ...checked, cashierId: currentUserId });
            if (!paid) throw httpError(409, "Esta orden ya fue cobrada o anulada");
            result = { change: checked.change, total: checked.total, shortages: paid.shortages };
        } else {
            await ordersRepository.updateStatus(id, status);
        }

        // aviso de la cocina al mesero: al quedar lista le llega a quien tomo la orden; al entregarla se cierra solo
        const table = Number(current.tableNumber);
        if (status === "LISTA_PARA_ENTREGA" && current.waiterId) await ordersRepository.notifyReady(table, Number(current.waiterId)).catch(() => {});
        else await ordersRepository.resolveReady(table).catch(() => {});

        await changesRepository.create({
            usuarioId: currentUserId,
            tabla: "orden",
            registroId: id,
            accion: status,
            motivo: null,
        });
        return result;
    },

    // cierre de caja de un dia (?date=2026-11-28, por defecto hoy): totales por forma de pago y las ordenes cobradas
    async cashClose(query = {}) {
        const date = query.date ? parseDate(query.date, "La fecha") : new Date().toLocaleDateString("en-CA");
        const [orders, counts] = await Promise.all([ordersRepository.paidOn(date), ordersRepository.cashCountsOn(date)]);
        return { date, ...summarizeCashClose(orders), orders, counts };
    },

    // arqueo: se guarda lo que se conto en el cajon contra lo que deberia haber segun las ventas en efectivo
    async saveCashCount({ date, counted, notes } = {}, userId) {
        const day = date ? parseDate(date, "La fecha") : new Date().toLocaleDateString("en-CA");
        const summary = summarizeCashClose(await ordersRepository.paidOn(day));
        const result = cashCount(summary.cash.inDrawer, counted);
        const text = String(notes ?? "").trim();
        if (text.length > 300) throw httpError(400, "La observación puede tener máximo 300 caracteres", { field: "notes" });
        if (result.difference !== 0 && text.length < 3) {
            throw httpError(400, "Si no cuadra, escribe una observación (qué pasó con la diferencia)", { field: "notes" });
        }
        const saved = await ordersRepository.saveCashCount({ date: day, ...result, salesTotal: summary.total, notes: text, userId });
        return { id: saved.id, ...result };
    },

    // ===== llamados de la carta del QR =====
    // cada vez que alguien pregunta: queda como conectado, se reparten los llamados y ve los suyos
    async pendingCalls(userId, busy) {
        const waiter = await ordersRepository.isWaiter(userId);
        if (waiter) await ordersRepository.touchPresence(userId, busy);
        await ordersRepository.rebalanceCalls(planAssignments);
        const calls = await ordersRepository.pendingCalls();
        const mine = visibleFor(calls, userId, waiter).map((call) => ({
            ...call,
            // forMe: le suena a este mesero (es suyo o es para todos porque no hay nadie libre)
            forMe: waiter ? !call.acceptedById && (call.assignedToId === userId || call.assignedToId === null) : false,
            mineAccepted: call.acceptedById === userId,
        }));
        return { calls: mine, me: waiter ? await ordersRepository.waiterStatus(userId) : null };
    },

    async acceptCall(id, userId) {
        const result = await ordersRepository.acceptCall(id, userId);
        if (result.ok) return result.call;
        if (result.done) throw httpError(404, "Ese llamado ya fue atendido");
        throw httpError(409, result.by ? `Esa mesa ya la atiende ${result.by}` : "Esa mesa ya la atiende otra persona");
    },

    // lo llama la carta publica: la mesa tiene que existir y estar activa
    async createCall(number, type) {
        const tableNumber = Number(number);
        if (!Number.isInteger(tableNumber) || tableNumber < 1) throw httpError(404, "Mesa no encontrada");
        if (!["MESERO", "CUENTA"].includes(type)) throw httpError(400, "Tipo de llamado no válido");
        const table = await tablesRepository.findActiveByNumber(tableNumber);
        if (!table) throw httpError(404, "Mesa no encontrada");
        const result = await ordersRepository.createCall(tableNumber, type);
        // se le asigna de una a un mesero disponible (asi le suena apenas pregunte, sin esperar otra vuelta)
        await ordersRepository.rebalanceCalls(planAssignments).catch(() => {});
        // si pide la cuenta y ya le entregaron el pedido, la orden pasa a "pidio la cuenta" (en el mapa sale en rojo)
        if (type === "CUENTA") await ordersRepository.markBillRequested(tableNumber);
        return result;
    },

    async attendCall(id, userId) {
        const done = await ordersRepository.attendCall(id, userId);
        if (!done) throw httpError(404, "Ese llamado ya fue atendido");
    },

    async publicTable(number) {
        const tableNumber = Number(number);
        const table = Number.isInteger(tableNumber) && tableNumber > 0 ? await tablesRepository.findActiveByNumber(tableNumber) : null;
        if (!table) throw httpError(404, "Mesa no encontrada");
        return { number: table.number, zone: table.zone };
    },

    // tablero del inicio
    async stats() {
        return ordersRepository.stats();
    },

    // anular deja la orden en CANCELADA y guarda quien lo hizo
    async cancel(id, { reason } = {}, currentUserId) {
        const current = await ordersRepository.findById(id);
        if (!current) throw httpError(404, "No se encontro la orden solicitada");

        if (current.status === "PAGADA" || current.status === "CANCELADA") {
            throw httpError(400, "Esta orden ya está cerrada y no puede anularse");
        }

        await ordersRepository.updateStatus(id, "CANCELADA");
        // si tenia un aviso de "pedido listo" pendiente, ya no aplica
        await ordersRepository.resolveReady(Number(current.tableNumber)).catch(() => {});

        await changesRepository.create({
            usuarioId: currentUserId,
            tabla: "orden",
            registroId: id,
            accion: "ANULAR",
            motivo: reason,
        });
    },
};

// backend/src/features/orders/orders.calls.js
// a quien le toca cada llamado de una mesa (sin base de datos, para poder probarlo solo)
//
// - disponible = mesero conectado (abrio Flora hace poco), que no esta tomando un pedido ni atendiendo otra mesa
// - cada llamado sin aceptar se le asigna a un disponible, repartiendo: primero a los que no tienen otro llamado encima
//   y entre ellos al que hace mas tiempo no le llega uno
// - si el asignado no le da "Atender" en REASSIGN_SECONDS, o deja de estar disponible, pasa al siguiente disponible
// - si no hay ningun disponible, el llamado queda para todos (asignado = null)

export const REASSIGN_SECONDS = 30;

// pending: [{ id, assignedTo, assignedAt (Date|null) }] llamados sin aceptar, el mas viejo primero
// available: [{ id, lastAssignedAt (Date|null) }] meseros disponibles
// devuelve los cambios: [{ id, to }] (to = id del mesero o null para todos)
export function planAssignments(pending, available, now = new Date()) {
    const free = available.map((w) => w.id);
    const lastAt = new Map(available.map((w) => [w.id, w.lastAssignedAt ? new Date(w.lastAssignedAt).getTime() : 0]));
    // cuantos llamados tiene encima cada mesero en esta vuelta
    const load = new Map(free.map((id) => [id, 0]));
    const changes = [];

    // primero se cuentan los que se quedan como estan
    const keep = new Set();
    for (const call of pending) {
        const age = call.assignedAt ? (now - new Date(call.assignedAt)) / 1000 : Infinity;
        if (call.assignedTo && load.has(call.assignedTo) && age < REASSIGN_SECONDS) {
            keep.add(call.id);
            load.set(call.assignedTo, load.get(call.assignedTo) + 1);
        }
    }

    for (const call of pending) {
        if (keep.has(call.id)) continue;
        // si se le vencio el tiempo, se busca a otro; el mismo solo si no hay nadie mas
        const others = free.filter((id) => id !== call.assignedTo);
        const pool = others.length ? others : free;
        const next = [...pool].sort((a, b) => load.get(a) - load.get(b) || lastAt.get(a) - lastAt.get(b) || a - b)[0] ?? null;
        // si no hay a quien darselo y ya estaba para todos, no cambia nada
        if (next === null && call.assignedTo === null) continue;
        // si es el mismo (el unico disponible) igual se guarda para renovarle el tiempo
        changes.push({ id: call.id, to: next });
        if (next !== null) {
            load.set(next, load.get(next) + 1);
            lastAt.set(next, now.getTime());
        }
    }
    return changes;
}

// que llamados ve cada quien:
// el mesero ve los que acepto el, y los sin aceptar que son para el o para todos; quien no es mesero (administrador, caja) ve todos
export function visibleFor(calls, userId, isWaiter) {
    if (!isWaiter) return calls;
    return calls.filter((c) => c.acceptedById === userId || (!c.acceptedById && (c.assignedToId === userId || c.assignedToId === null)));
}

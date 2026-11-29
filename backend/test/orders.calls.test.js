// pruebas del reparto de llamados entre meseros
import { test } from "node:test";
import assert from "node:assert/strict";
import { planAssignments, visibleFor, REASSIGN_SECONDS } from "../src/features/orders/orders.calls.js";

const now = new Date("2026-11-29T12:00:00");
const ago = (s) => new Date(now.getTime() - s * 1000);

test("un llamado nuevo le llega al mesero disponible al que hace mas no le llega uno", () => {
    const changes = planAssignments([{ id: 1, assignedTo: null, assignedAt: null }], [{ id: 2, lastAssignedAt: ago(60) }, { id: 3, lastAssignedAt: ago(600) }], now);
    assert.deepEqual(changes, [{ id: 1, to: 3 }]);
});

test("dos llamados a la vez se reparten entre dos meseros", () => {
    const changes = planAssignments(
        [{ id: 1, assignedTo: null, assignedAt: null }, { id: 2, assignedTo: null, assignedAt: null }],
        [{ id: 2, lastAssignedAt: null }, { id: 3, lastAssignedAt: null }],
        now,
    );
    assert.deepEqual(changes.map((c) => c.to).sort(), [2, 3]);
});

test("si el asignado no responde a tiempo pasa al otro", () => {
    const changes = planAssignments([{ id: 1, assignedTo: 2, assignedAt: ago(REASSIGN_SECONDS + 1) }], [{ id: 2, lastAssignedAt: ago(31) }, { id: 3, lastAssignedAt: ago(900) }], now);
    assert.deepEqual(changes, [{ id: 1, to: 3 }]);
});

test("si el asignado sigue a tiempo y disponible no se mueve", () => {
    assert.deepEqual(planAssignments([{ id: 1, assignedTo: 2, assignedAt: ago(5) }], [{ id: 2, lastAssignedAt: ago(5) }, { id: 3, lastAssignedAt: null }], now), []);
});

test("si el asignado se ocupa (toma un pedido) pasa al disponible", () => {
    assert.deepEqual(planAssignments([{ id: 1, assignedTo: 2, assignedAt: ago(5) }], [{ id: 3, lastAssignedAt: null }], now), [{ id: 1, to: 3 }]);
});

test("sin meseros disponibles el llamado queda para todos", () => {
    assert.deepEqual(planAssignments([{ id: 1, assignedTo: 2, assignedAt: ago(5) }], [], now), [{ id: 1, to: null }]);
    assert.deepEqual(planAssignments([{ id: 1, assignedTo: null, assignedAt: null }], [], now), []);
});

test("cada mesero ve lo suyo o lo que es para todos; el administrador ve todo", () => {
    const calls = [
        { id: 1, assignedToId: 2, acceptedById: null },
        { id: 2, assignedToId: 3, acceptedById: null },
        { id: 3, assignedToId: null, acceptedById: null },
        { id: 4, assignedToId: 3, acceptedById: 2 },
    ];
    assert.deepEqual(visibleFor(calls, 2, true).map((c) => c.id), [1, 3, 4]);
    assert.deepEqual(visibleFor(calls, 3, true).map((c) => c.id), [2, 3]);
    assert.equal(visibleFor(calls, 1, false).length, 4);
});

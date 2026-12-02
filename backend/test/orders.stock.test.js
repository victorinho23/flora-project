// pruebas de cuanto deja pedir el inventario
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkItems, needsFor, dishLeft } from "../src/features/orders/orders.stock.js";

const recipes = { 1: [{ productId: "MASA", quantity: 1 }, { productId: "QUESO", quantity: 2 }], 2: [{ productId: "QUESO", quantity: 1 }] };
const stock = { MASA: { name: "Masa de pizza", available: 30 }, QUESO: { name: "Queso mozzarella", available: 50 } };
const names = { 1: "Pizza margarita", 2: "Pan de ajo" };

test("suma lo que necesita cada producto", () => {
    assert.deepEqual(needsFor([{ dishId: 1, quantity: 3 }, { dishId: 2, quantity: 4 }], recipes), { MASA: 3, QUESO: 10 });
});

test("si alcanza deja pedir", () => {
    assert.equal(checkItems([{ dishId: 1, quantity: 25 }], recipes, stock, names).ok, true);
});

test("40 pizzas con masa para 30: no deja y dice cuantas alcanzan", () => {
    const r = checkItems([{ dishId: 1, quantity: 40 }], recipes, stock, names);
    assert.equal(r.ok, false);
    assert.equal(r.max, 25); // el queso alcanza para 25 (50 / 2), menos que la masa (30)
    assert.match(r.message, /solo se pueden pedir 25 \(falta Queso mozzarella\)/);
});

test("lo que usan otros platillos del mismo pedido tambien cuenta", () => {
    const r = checkItems([{ dishId: 2, quantity: 30 }, { dishId: 1, quantity: 20 }], recipes, stock, names);
    assert.equal(r.ok, false);
    assert.match(r.message, /queso mozzarella|Queso mozzarella/);
});

test("platillos sin receta no tienen limite", () => {
    assert.equal(checkItems([{ dishId: 9, quantity: 500 }], recipes, stock, names).ok, true);
});

test("si se acabo dice que se acabo", () => {
    const r = checkItems([{ dishId: 1, quantity: 1 }], recipes, { ...stock, MASA: { name: "Masa de pizza", available: 0 } }, names);
    assert.equal(r.max, 0);
    assert.match(r.message, /se acabó Masa de pizza/);
});

test("al editar una orden vieja que ya pasaba el limite, si no se pide mas no la frena", () => {
    const previous = [{ dishId: 1, quantity: 40 }];
    assert.equal(checkItems([{ dishId: 1, quantity: 40 }], recipes, stock, names, previous).ok, true);
    assert.equal(checkItems([{ dishId: 1, quantity: 41 }], recipes, stock, names, previous).ok, false);
});

test("la carta sabe si un platillo esta agotado", () => {
    assert.equal(dishLeft(recipes[1], stock), 25);
    assert.equal(dishLeft(recipes[1], { ...stock, MASA: { name: "Masa", available: 0 } }), 0);
    assert.equal(dishLeft([], stock), Infinity);
});

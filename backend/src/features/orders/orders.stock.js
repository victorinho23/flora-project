// backend/src/features/orders/orders.stock.js
// cuanto se puede pedir de cada platillo segun el inventario (sin base de datos, para probarlo solo)
//
// stock: { productId: { name, available } } -> lo que queda en lotes disponibles y sin vencer,
//        menos lo que ya esta comprometido en ordenes abiertas (todavia no se descuenta porque se descuenta al cobrar)
// recipes: { dishId: [{ productId, quantity }] } -> lo que usa una unidad de cada platillo
// los platillos sin receta no tienen limite (no se sabe que gastan)

// cuanto necesita el pedido de cada producto
export function needsFor(items, recipes) {
    const needs = {};
    for (const item of items) {
        for (const part of recipes[item.dishId] ?? []) {
            needs[part.productId] = (needs[part.productId] ?? 0) + part.quantity * item.quantity;
        }
    }
    return needs;
}

// revisa si alcanza; si no, devuelve el primer problema con un mensaje claro para el mesero
// previous: lo que ya tenia la orden al editarla (si no se pide mas de un producto, no se frena
// aunque falte, asi las ordenes que ya estaban hechas se pueden seguir editando)
export function checkItems(items, recipes, stock, dishNames = {}, previous = []) {
    const needs = needsFor(items, recipes);
    const before = needsFor(previous, recipes);
    for (const [productId, needed] of Object.entries(needs)) {
        const available = Math.max(0, stock[productId]?.available ?? 0);
        if (needed <= available || needed <= (before[productId] ?? 0)) continue;
        // que platillo del pedido usa ese producto (para decir cuantos alcanzan)
        const item = items.find((it) => (recipes[it.dishId] ?? []).some((part) => part.productId === productId));
        // cuantos alcanzan de ese platillo: el producto que menos rinde manda
        // (lo que usan los otros platillos del mismo pedido tambien cuenta)
        let max = Infinity;
        let limiting = productId;
        for (const part of recipes[item.dishId]) {
            const others = (needs[part.productId] ?? 0) - part.quantity * item.quantity;
            const fits = Math.max(0, Math.floor((Math.max(0, stock[part.productId]?.available ?? 0) - others) / part.quantity));
            if (fits < max) {
                max = fits;
                limiting = part.productId;
            }
        }
        const dish = dishNames[item.dishId] ?? "ese platillo";
        const product = stock[limiting]?.name ?? "un producto";
        return {
            ok: false,
            dishId: item.dishId,
            max,
            message: max > 0
                ? `No alcanza el inventario: de ${dish} solo se pueden pedir ${max} (falta ${product}).`
                : `No alcanza el inventario para ${dish}: se acabó ${product}.`,
        };
    }
    return { ok: true };
}

// cuantos se pueden hacer de un platillo con lo que queda (Infinity si no tiene receta)
// lo usa la carta del QR para poner "Agotado"
export function dishLeft(recipe = [], stock = {}) {
    if (!recipe.length) return Infinity;
    return Math.min(...recipe.map((part) => Math.max(0, Math.floor((stock[part.productId]?.available ?? 0) / part.quantity))));
}

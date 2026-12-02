// backend/src/features/dishes/dishes.service.js

import { dishesRepository } from "./dishes.repository.js";
import { changesRepository } from "../changes/changes.repository.js";
import { imageUrl, imagePath, removeImage } from "../../config/upload.js";
import { parseIds } from "../../config/reportFilters.js";
import { ordersRepository } from "../orders/orders.repository.js";
import { dishLeft } from "../orders/orders.stock.js";

const httpError = (status, message, field) => Object.assign(new Error(message), { status, field });

// arma la url completa de la imagen
const toDish = (row) => row && { ...row, image: imageUrl(row.image) };

// los datos llegan como texto desde el formulario (multipart)
const cleanData = (data, file) => ({
    name: data.dishName?.trim(),
    price: Number(data.dishPrice),
    categoryId: Number(data.dishCategory),
    description: data.dishDescription?.trim() || null,
    isEnabled: String(data.isEnabled) !== "false",
    image: imagePath(file),
});

// receta: llega como texto JSON desde el formulario: [{ productId, quantity }]
// devuelve undefined si no la mandaron (asi al editar sin tocarla se conserva)
const parseRecipe = async (raw) => {
    if (raw === undefined || raw === null || raw === "") return undefined;
    let list;
    try {
        list = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
        throw httpError(400, "La receta no tiene un formato válido", "recipe");
    }
    if (!Array.isArray(list)) throw httpError(400, "La receta no tiene un formato válido", "recipe");

    // si repiten un producto se suman las cantidades
    const merged = new Map();
    for (const item of list) {
        const productId = String(item.productId ?? "").trim();
        const quantity = Number(item.quantity);
        if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
            throw httpError(400, "Cada producto de la receta necesita una cantidad entera mayor a 0", "recipe");
        }
        merged.set(productId, (merged.get(productId) ?? 0) + quantity);
    }
    const items = [...merged].map(([productId, quantity]) => ({ productId, quantity }));
    const existing = await dishesRepository.existingProducts(items.map((item) => item.productId));
    const missing = items.find((item) => !existing.has(item.productId));
    if (missing) throw httpError(400, `El producto ${missing.productId} ya no existe en el inventario`, "recipe");
    return items;
};

const validate = async (dish, excludeId) => {
    if (!dish.name || dish.name.length < 3) throw httpError(400, "El nombre debe tener minimo 3 caracteres", "dishName");
    if (!Number.isInteger(dish.price) || dish.price <= 0) throw httpError(400, "El precio debe ser un numero positivo", "dishPrice");
    if (!dish.categoryId) throw httpError(400, "Debe seleccionar una categoria", "dishCategory");

    if (await dishesRepository.existsName(dish.name, dish.categoryId, excludeId)) {
        throw httpError(409, "Ya existe un platillo con este nombre en la misma categoría", "dishName");
    }
};

export const dishesService = {
    async getAll() {
        const dishes = await dishesRepository.getAll();
        return dishes.map(toDish);
    },

    // carta publica (QR de la mesa): solo platillos habilitados, agrupados por categoria
    async publicMenu() {
        const dishes = (await dishesRepository.getAll()).filter((dish) => dish.is_active).map(toDish);
        // lo que queda del inventario (menos lo apartado en ordenes sin cobrar) para marcar los agotados
        // si algo falla con el inventario la carta igual sale, solo que sin agotados
        const { stock, recipes } = await ordersRepository.stockForOrders().catch(() => ({ stock: {}, recipes: {} }));
        const categories = new Map();
        for (const dish of dishes) {
            if (!categories.has(dish.category)) categories.set(dish.category, []);
            const soldOut = dishLeft(recipes[dish.id], stock) === 0;
            categories.get(dish.category).push({ id: dish.id, name: dish.name, price: dish.price, description: dish.description ?? "", image: dish.image, soldOut });
        }
        return [...categories].map(([name, items]) => ({ name, items })).sort((a, b) => a.name.localeCompare(b.name, "es"));
    },

    // reporte: ?ids=1,2
    async getReport(query) {
        const dishes = await dishesRepository.report({ ids: parseIds(query.ids) });
        return dishes.map(toDish);
    },

    async getById(id) {
        const dish = await dishesRepository.findById(id);
        if (!dish) throw httpError(404, "No se encontro el platillo solicitado");
        // con su receta (si falta la migracion 0043 se devuelve sin receta)
        const recipe = await dishesRepository.getRecipe(id).catch(() => []);
        return { ...toDish(dish), recipe };
    },

    async create(data, file) {
        const dish = cleanData(data, file);
        await validate(dish);
        const recipe = await parseRecipe(data.recipe);
        const created = await dishesRepository.create(dish);
        if (recipe?.length) await dishesRepository.setRecipe(created.id ?? created.dishId, recipe);
        return created;
    },

    async update(id, data, file) {
        const current = await dishesRepository.findById(id);
        if (!current) throw httpError(404, "No se encontro el platillo solicitado");

        const dish = cleanData(data, file);
        try {
            await validate(dish, id);

            if (!dish.isEnabled && current.is_active && await dishesRepository.isInActiveOrder(id)) {
                throw httpError(409, `${current.name} está en una orden en proceso. Inhabilítalo cuando la orden se pague o se cancele.`);
            }

            const recipe = await parseRecipe(data.recipe);
            const updated = await dishesRepository.update(id, dish);
            if (recipe) await dishesRepository.setRecipe(id, recipe);
            // si llego foto nueva, la vieja ya no se usa y se borra
            if (file) removeImage(current.image);
            return updated;
        } catch (error) {
            // si algo fallo, la foto que alcanzo a subir no queda huerfana
            if (file) removeImage(imagePath(file));
            throw error;
        }
    },

    async updateStatus(id, { isActive, reason }, currentUserId) {
        const dish = await dishesRepository.findById(id);
        if (!dish) throw httpError(404, "No se encontro el platillo solicitado");

        if (!isActive && await dishesRepository.isInActiveOrder(id)) {
            throw httpError(409, `${dish.name} está en una orden en proceso. Inhabilítalo cuando la orden se pague o se cancele.`);
        }

        await dishesRepository.updateStatus(id, Boolean(isActive));

        await changesRepository.create({
            usuarioId: currentUserId,
            tabla: "platillo",
            registroId: id,
            accion: isActive ? "HABILITAR" : "INHABILITAR",
            motivo: reason,
        });
    },
};

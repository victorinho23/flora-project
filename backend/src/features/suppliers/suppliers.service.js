// backend/src/features/suppliers/suppliers.service.js

import { suppliersRepository } from "./suppliers.repository.js";
import { changesRepository } from "../changes/changes.repository.js";
import { parseIds, parseBoolean, parseOption } from "../../config/reportFilters.js";

// tipos de documento que maneja el formulario de proveedores
const DOCUMENT_TYPES = ["NIT", "CC", "CE", "PEP", "PPT"];

const httpError = (status, message, field) => Object.assign(new Error(message), { status, field });

const cleanData = (data) => ({
    companyName: data.companyName?.trim(),
    documentType: data.documentType,
    documentNumber: String(data.documentNumber ?? "").replace(/\D/g, ""),
    products: [...new Set((data.products ?? []).map(String))],
    phone: data.phone?.trim(),
    email: data.email?.trim().toLowerCase(),
    address: data.address?.trim() || null,
    category: data.category,
    observations: data.observations?.trim() || null,
    isActive: data.isActive !== false && data.isActive !== "false",
});

const validate = async (supplier, excludeId) => {
    if (!supplier.companyName || supplier.companyName.length < 3) throw httpError(400, "El nombre de la empresa debe tener minimo 3 caracteres", "companyName");
    if (!supplier.documentType) throw httpError(400, "Debe seleccionar un tipo de documento", "documentType");
    if (!supplier.documentNumber) throw httpError(400, "El numero de documento es obligatorio", "documentNumber");
    if (!/^[0-9]{7,15}$/.test(supplier.phone ?? "")) throw httpError(400, "El telefono debe tener entre 7 y 15 digitos", "phone");
    if (!supplier.email) throw httpError(400, "El correo es obligatorio", "email");
    if (!supplier.category) throw httpError(400, "Debe seleccionar una categoria", "category");

    // No se permite un numero de documento repetido
    if (await suppliersRepository.existsDocument(supplier.documentNumber, excludeId)) {
        throw httpError(409, "Ya existe otro proveedor con este número de documento", "documentNumber");
    }
};

export const suppliersService = {
    async getAll() {
        return await suppliersRepository.getAll();
    },

    // reporte: ?ids=1,2  ?status=true|false  ?documentType=NIT  ?product=P001
    async getReport(query) {
        const filters = {
            ids: parseIds(query.ids),
            status: parseBoolean(query.status),
            documentType: parseOption(query.documentType, DOCUMENT_TYPES, "El tipo de documento"),
            product: query.product?.trim() || undefined,
        };

        return await suppliersRepository.report(filters);
    },

    async getById(id) {
        const supplier = await suppliersRepository.findById(id);
        if (!supplier) throw httpError(404, "Proveedor no encontrado");
        return supplier;
    },

    async create(data) {
        const supplier = cleanData(data);
        await validate(supplier);

        if (!supplier.isActive && supplier.products.length) {
            throw httpError(400, "Un proveedor inhabilitado no puede asociarse con nuevos productos", "products");
        }

        return await suppliersRepository.save(supplier);
    },

    async update(id, data) {
        const current = await suppliersRepository.findById(id);
        if (!current) throw httpError(404, "Proveedor no encontrado");

        const supplier = cleanData(data);
        await validate(supplier, id);

        // inhabilitado puede conservar sus productos pero no recibir nuevos
        const added = supplier.products.filter((productId) => !current.products.includes(productId));
        if (!supplier.isActive && added.length) {
            throw httpError(400, "Un proveedor inhabilitado no puede asociarse con nuevos productos", "products");
        }

        return await suppliersRepository.save(supplier, id);
    },

    async updateStatus(id, { isActive, reason }, currentUserId) {
        const current = await suppliersRepository.findById(id);
        if (!current) throw httpError(404, "Proveedor no encontrado");

        await suppliersRepository.updateStatus(id, Boolean(isActive));

        await changesRepository.create({
            usuarioId: currentUserId,
            tabla: "proveedor",
            registroId: id,
            accion: isActive ? "HABILITAR" : "INHABILITAR",
            motivo: reason,
        });
    },

    async updateContacts(items = []) {
        const clean = items.map((item) => ({
            id: Number(item.id),
            phone: String(item.phone ?? "").trim(),
            isActive: Boolean(item.isActive),
        }));

        const invalid = clean.find((item) => !/^[0-9]{7,15}$/.test(item.phone));
        if (invalid) throw httpError(400, "Todos los telefonos deben tener entre 7 y 15 digitos");

        await suppliersRepository.updateContacts(clean);
    },

    // registra una compra: [{ productId, quantity, unitCost, expiration }] -> lotes nuevos en el inventario
    async createPurchase(id, data = {}, userId) {
        const supplier = await suppliersRepository.findById(id);
        if (!supplier) throw httpError(404, "No se encontro el proveedor solicitado");
        if (!supplier.isActive) throw httpError(400, "El proveedor está inhabilitado: habilítalo para registrarle compras");

        const invoice = String(data.invoice ?? "").trim();
        const notes = String(data.notes ?? "").trim();
        if (invoice.length > 40) throw httpError(400, "El número de factura puede tener máximo 40 caracteres", "invoice");
        if (notes.length > 300) throw httpError(400, "La observación puede tener máximo 300 caracteres", "notes");

        const rawItems = Array.isArray(data.items) ? data.items : [];
        if (!rawItems.length) throw httpError(400, "Agrega al menos un producto a la compra", "items");
        if (rawItems.length > 50) throw httpError(400, "Una compra puede tener máximo 50 productos", "items");

        const today = new Date().toLocaleDateString("en-CA");
        const items = rawItems.map((item, index) => {
            const row = `fila ${index + 1}`;
            const productId = String(item.productId ?? "").trim();
            const quantity = Number(item.quantity);
            const unitCost = Number(item.unitCost);
            const expiration = String(item.expiration ?? "");
            if (!productId) throw httpError(400, `Elige el producto (${row})`, "items");
            if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) throw httpError(400, `La cantidad debe ser un entero mayor a 0 (${row})`, "items");
            if (!Number.isInteger(unitCost) || unitCost < 0) throw httpError(400, `El costo debe ser un valor entero (${row})`, "items");
            if (!/^\d{4}-\d{2}-\d{2}$/.test(expiration) || Number.isNaN(Date.parse(expiration))) throw httpError(400, `La fecha de vencimiento no es válida (${row})`, "items");
            if (expiration <= today) throw httpError(400, `La fecha de vencimiento debe ser después de hoy (${row})`, "items");
            return { productId, quantity, unitCost, expiration };
        });

        const existing = await suppliersRepository.existingProducts(items.map((item) => item.productId));
        const missing = items.find((item) => !existing.has(item.productId));
        if (missing) throw httpError(400, `El producto ${missing.productId} no existe en el inventario`, "items");

        const purchase = await suppliersRepository.createPurchase(id, { invoice, notes, items }, userId);
        await changesRepository.create({ usuarioId: userId, tabla: "proveedor", registroId: id, accion: "COMPRA", motivo: invoice ? `Factura ${invoice}` : null });
        return purchase;
    },

    async getPurchases(id) {
        const supplier = await suppliersRepository.findById(id);
        if (!supplier) throw httpError(404, "No se encontro el proveedor solicitado");
        return suppliersRepository.getPurchases(id);
    },
};

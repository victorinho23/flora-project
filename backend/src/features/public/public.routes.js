// backend/src/features/public/public.routes.js
// rutas SIN sesion: la carta digital que abren los clientes con el QR de la mesa
// solo devuelve lo que se ve en la carta (platillos habilitados), nada de precios de costo ni inventario

import { Router } from "express";
import { dishesService } from "../dishes/dishes.service.js";
import { ordersService } from "../orders/orders.service.js";
import { rateLimit } from "../../middlewares/rateLimit.middleware.js";

const router = Router();

// un cliente normal abre la carta pocas veces; esto frena a quien la pida en bucle
const menuLimit = rateLimit({ max: 120, windowMinutes: 15, message: "Demasiadas consultas a la carta." });

// GET /api/public/menu -> categorias con sus platillos habilitados
router.get("/menu", menuLimit, async (req, res) => {
    try {
        // poco cache para que los agotados se vean pronto
        res.set("Cache-Control", "public, max-age=20");
        res.json(await dishesService.publicMenu());
    } catch (err) {
        console.error("ERROR BACKEND", err);
        res.status(500).json({ error: "No se pudo cargar la carta" });
    }
});

// GET /api/public/tables/7 -> si la mesa existe (la carta solo muestra los botones de llamar en mesas reales)
router.get("/tables/:number", menuLimit, async (req, res) => {
    try {
        res.json(await ordersService.publicTable(req.params.number));
    } catch (err) {
        res.status(err.status || 500).json({ error: err.status ? err.message : "No se pudo revisar la mesa" });
    }
});

// llamar al mesero o pedir la cuenta desde la mesa; maximo 10 avisos cada 10 minutos por celular
const callLimit = rateLimit({ max: 10, windowMinutes: 10, message: "Ya enviaste varios avisos, tu mesero ya va en camino." });

// POST /api/public/tables/7/call  { type: "MESERO" | "CUENTA" }
router.post("/tables/:number/call", callLimit, async (req, res) => {
    try {
        const type = String(req.body?.type ?? "");
        const result = await ordersService.createCall(req.params.number, type);
        const message = result.repeated ? "Ya le avisamos a tu mesero" : type === "CUENTA" ? "Listo, ya te llevan la cuenta" : "Listo, tu mesero ya fue avisado";
        res.status(result.repeated ? 200 : 201).json({ message });
    } catch (err) {
        if (!err.status) console.error("ERROR BACKEND", err);
        res.status(err.status || 500).json({ error: err.status ? err.message : "No se pudo enviar el aviso, llama a tu mesero" });
    }
});

export default router;

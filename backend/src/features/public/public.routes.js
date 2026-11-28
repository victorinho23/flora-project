// backend/src/features/public/public.routes.js
// rutas SIN sesion: la carta digital que abren los clientes con el QR de la mesa
// solo devuelve lo que se ve en la carta (platillos habilitados), nada de precios de costo ni inventario

import { Router } from "express";
import { dishesService } from "../dishes/dishes.service.js";
import { rateLimit } from "../../middlewares/rateLimit.middleware.js";

const router = Router();

// un cliente normal abre la carta pocas veces; esto frena a quien la pida en bucle
const menuLimit = rateLimit({ max: 120, windowMinutes: 15, message: "Demasiadas consultas a la carta." });

// GET /api/public/menu -> categorias con sus platillos habilitados
router.get("/menu", menuLimit, async (req, res) => {
    try {
        res.set("Cache-Control", "public, max-age=60");
        res.json(await dishesService.publicMenu());
    } catch (err) {
        console.error("ERROR BACKEND", err);
        res.status(500).json({ error: "No se pudo cargar la carta" });
    }
});

export default router;

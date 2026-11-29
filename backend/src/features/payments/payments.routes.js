// backend/src/features/payments/payments.routes.js
// medios de pago del negocio (Configuracion): solo el administrador los crea y cambia;
// quien cobra solo ve los activos para mostrarle al cliente a donde pagar. Las fotos del QR quedan en uploads/pagos

import { Router } from "express";
import { paymentsController } from "./payments.controller.js";
import { authenticateToken } from "../../middlewares/auth.middleware.js";
import { requireAdmin, requireAnyPermission } from "../../middlewares/permission.middleware.js";
import { uploadTo, verifyImage, RECEIPTS_FOLDER } from "../../config/upload.js";

const router = Router();

router.use(authenticateToken);

// GET /api/payments/methods -> los activos, para el panel de cobro
router.get("/methods", requireAnyPermission("ordenes_actualizar", "ordenes_cierre_caja"), paymentsController.getActive);

// GET /api/payments/methods/all -> todos, para Configuracion
router.get("/methods/all", requireAdmin, paymentsController.getAll);

// POST /api/payments/methods -> la foto del QR oficial llega en qrImage (opcional)
router.post("/methods", requireAdmin, uploadTo("pagos").single("qrImage"), verifyImage, paymentsController.create);

// PUT /api/payments/methods/:id
router.put("/methods/:id", requireAdmin, uploadTo("pagos").single("qrImage"), verifyImage, paymentsController.update);

// POST /api/payments/receipts -> foto del comprobante que toma el mesero al cobrar (llega en receipt)
// devuelve el nombre, que se manda con el pago; la foto no queda publica
router.post("/receipts", requireAnyPermission("ordenes_actualizar", "ordenes_cierre_caja"), uploadTo(RECEIPTS_FOLDER).single("receipt"), verifyImage, paymentsController.uploadReceipt);

// GET /api/payments/receipts/:name -> ver el comprobante (quien ve ordenes o hace el cierre de caja)
router.get("/receipts/:name", requireAnyPermission("ordenes_listar", "ordenes_cierre_caja"), paymentsController.viewReceipt);

// PATCH /api/payments/methods/:id/status -> { isActive }
router.patch("/methods/:id/status", requireAdmin, paymentsController.updateStatus);

export default router;

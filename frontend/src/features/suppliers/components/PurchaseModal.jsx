// src/features/suppliers/components/PurchaseModal.jsx
// registrar una compra a un proveedor: cada producto entra al inventario como un lote nuevo
// (cantidad, costo y fecha de vencimiento) y abajo salen las compras anteriores de ese proveedor
// suppliers: lista para elegir; initialSupplierId: el que viene elegido (desde el detalle); products: opciones del inventario
import { useEffect, useState } from "react";
import { ShoppingCart, Plus, Trash2, PackagePlus } from "lucide-react";
import { DetailModal, Button, Input, Select, Textarea } from "@/shared";
import { getSupplierPurchases, createSupplierPurchase } from "../services/supplierService";
import { showSuccesAlert, showUnexpectedErrorAlert, showConfirmAlert } from "@/shared/services/alertService";

const money = (value) => `$${Number(value ?? 0).toLocaleString("es-CO")}`;
const digits = (value) => value.replace(/\D/g, "");
const tomorrow = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toLocaleDateString("en-CA");
};
const emptyRow = () => ({ productId: "", quantity: "", unitCost: "", expiration: "" });
const card = "rounded-m3-lg border border-bd-s100 bg-bg-w px-4 py-3 shadow-m3-1";

export default function PurchaseModal({ open, onClose, suppliers = [], products = [], initialSupplierId = "", onSaved }) {
    const [supplierId, setSupplierId] = useState(String(initialSupplierId ?? ""));
    const [invoice, setInvoice] = useState("");
    const [notes, setNotes] = useState("");
    const [rows, setRows] = useState([emptyRow()]);
    const [history, setHistory] = useState({ id: null, items: [] });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    // compras anteriores del proveedor elegido
    const loadHistory = (id) => {
        if (!id) return Promise.resolve();
        return getSupplierPurchases(id).then((items) => setHistory({ id, items })).catch(() => setHistory({ id, items: [] }));
    };
    useEffect(() => {
        if (open && supplierId) loadHistory(supplierId);
    }, [open, supplierId]);

    if (!open) return null;

    const activeSuppliers = suppliers.filter((s) => s.isActive || String(s.id) === supplierId).map((s) => ({ id: String(s.id), label: s.companyName ?? s.providername }));
    const productOptions = products.map((p) => ({ id: p.id, label: `${p.name} (${p.id})` }));
    const total = rows.reduce((sum, r) => sum + Number(r.quantity || 0) * Number(r.unitCost || 0), 0);
    const pastPurchases = history.id === supplierId ? history.items : [];

    const updateRow = (index, changes) => setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...changes } : r)));

    const handleSave = async () => {
        setError("");
        if (!supplierId) return setError("Elige el proveedor");
        const filled = rows.filter((r) => r.productId || r.quantity || r.unitCost || r.expiration);
        if (!filled.length) return setError("Agrega al menos un producto");
        const incomplete = filled.findIndex((r) => !r.productId || !r.quantity || r.unitCost === "" || !r.expiration);
        if (incomplete >= 0) return setError(`Completa producto, cantidad, costo y vencimiento (fila ${incomplete + 1})`);

        const confirmation = await showConfirmAlert({
            title: `¿Registrar la compra por ${money(total)}?`,
            text: `Entran ${filled.length} ${filled.length === 1 ? "producto" : "productos"} al inventario como lotes nuevos.`,
            confirmButtonText: "Registrar compra",
        });
        if (!confirmation.isConfirmed) return;

        setSaving(true);
        try {
            await createSupplierPurchase(supplierId, {
                invoice,
                notes,
                items: filled.map((r) => ({ productId: r.productId, quantity: Number(r.quantity), unitCost: Number(r.unitCost), expiration: r.expiration })),
            });
            await showSuccesAlert({ title: "Compra registrada", text: "Los productos ya están en el inventario.", timer: 3000 });
            setRows([emptyRow()]);
            setInvoice("");
            setNotes("");
            await loadHistory(supplierId);
            onSaved?.();
        } catch (err) {
            setError(err.message);
            await showUnexpectedErrorAlert({ text: err.message, timer: 3500 });
        } finally {
            setSaving(false);
        }
    };

    return (
        <DetailModal open onClose={onClose} icon={ShoppingCart} title="Registrar compra" subtitle="Lo que compres entra al inventario como lotes nuevos" size="max-w-5xl" bodyClassName="grid-cols-1" footer={false} closeOnBackdrop={false}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 [&_.w-80]:w-full">
                <Select label="Proveedor" htmlFor="purchase-supplier" value={supplierId} options={activeSuppliers} onChange={(e) => setSupplierId(e.target.value)} placeholder="Elige el proveedor" fullWidth />
                <Input label="Número de factura (opcional)" htmlFor="purchase-invoice" type="text" fullWidth maxLength={40} value={invoice} onChange={(e) => setInvoice(e.target.value)} placeholder="Ej: FV-1020" />
            </div>

            {/* productos de la compra */}
            <section className={`${card} space-y-3`}>
                <p className="flex items-center gap-2 text-m3-title-small font-bold text-br-s950"><PackagePlus size={18} className="text-br-t900" /> Productos</p>
                <ul className="space-y-3">
                    {rows.map((row, index) => (
                        <li key={index} className="grid grid-cols-2 lg:grid-cols-[minmax(0,2fr)_6rem_8rem_10rem_auto] gap-3 items-end [&_.w-80]:w-full">
                            <div className="col-span-2 lg:col-span-1">
                                <Select label={index === 0 ? "Producto" : undefined} htmlFor={`purchase-product-${index}`} value={row.productId} options={productOptions} onChange={(e) => updateRow(index, { productId: e.target.value })} placeholder="Elige un producto" size="md" fullWidth />
                            </div>
                            <Input label={index === 0 ? "Cantidad" : undefined} htmlFor={`purchase-qty-${index}`} type="text" inputMode="numeric" size="md" fullWidth value={row.quantity} onChange={(e) => updateRow(index, { quantity: digits(e.target.value) })} placeholder="0" />
                            <Input label={index === 0 ? "Costo unitario" : undefined} htmlFor={`purchase-cost-${index}`} type="text" inputMode="numeric" size="md" fullWidth value={row.unitCost} onChange={(e) => updateRow(index, { unitCost: digits(e.target.value) })} placeholder="$" />
                            <Input label={index === 0 ? "Vence" : undefined} htmlFor={`purchase-exp-${index}`} type="date" size="md" fullWidth min={tomorrow()} value={row.expiration} onChange={(e) => updateRow(index, { expiration: e.target.value })} />
                            <button type="button" onClick={() => setRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : [emptyRow()]))} aria-label={`Quitar la fila ${index + 1}`} className="m3-state grid place-items-center h-12 w-12 rounded-m3-full text-m3-error justify-self-end">
                                <Trash2 size={18} />
                            </button>
                        </li>
                    ))}
                </ul>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Button size="md" variant="contorno" type="button" onClick={() => setRows((prev) => [...prev, emptyRow()])} disabled={rows.length >= 50}>
                        <Plus size={16} />
                        Otro producto
                    </Button>
                    <p className="text-m3-title-medium font-bold text-br-s950">Total {money(total)}</p>
                </div>
            </section>

            <div className="[&_textarea]:h-20">
                <Textarea label="Observación (opcional)" htmlFor="purchase-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} placeholder="Ej: llegó una caja golpeada" />
            </div>

            {error && <p className="text-m3-body-medium text-m3-error" role="alert">{error}</p>}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 [&_button]:w-full sm:[&_button]:w-auto">
                <Button size="md" variant="contorno" type="button" onClick={onClose} disabled={saving}>Cerrar</Button>
                <Button size="md" variant="espresso" type="button" onClick={handleSave} disabled={saving}>
                    <ShoppingCart size={16} />
                    {saving ? "Guardando..." : "Registrar compra"}
                </Button>
            </div>

            {/* compras anteriores del proveedor */}
            {supplierId && (
                <section className={card}>
                    <p className="text-m3-title-small font-bold text-br-s950 mb-1">Compras anteriores</p>
                    {pastPurchases.length ? (
                        <ul className="divide-y divide-bd-s100">
                            {pastPurchases.map((p) => (
                                <li key={p.id} className="py-2 text-m3-body-medium">
                                    <div className="flex flex-wrap justify-between gap-2">
                                        <span className="font-semibold text-br-s950">{new Date(p.date).toLocaleDateString("es-CO", { dateStyle: "medium" })}{p.invoice ? ` · ${p.invoice}` : ""} · {p.user}</span>
                                        <span className="font-semibold text-br-t900">{money(p.total)}</span>
                                    </div>
                                    <p className="text-br-s800">{p.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</p>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-m3-body-medium text-br-s800">Todavía no hay compras registradas a este proveedor.</p>
                    )}
                </section>
            )}
        </DetailModal>
    );
}

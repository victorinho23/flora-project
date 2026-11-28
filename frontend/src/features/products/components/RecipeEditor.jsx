// src/features/products/components/RecipeEditor.jsx
// receta del platillo: que productos del inventario gasta cada plato y cuantas unidades
// al cobrar la orden el backend descuenta esto del inventario (lote que vence primero)
// value: [{ productId, name, quantity }]  onChange(lista nueva)
import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Select, Input, Button } from "@/shared";
import { getInventoryOptions } from "@/features/inventory/services/inventoryService";

export default function RecipeEditor({ value = [], onChange, error }) {
    const [products, setProducts] = useState([]);
    const [productId, setProductId] = useState("");
    const [quantity, setQuantity] = useState("1");

    useEffect(() => {
        getInventoryOptions().then(setProducts).catch(() => setProducts([]));
    }, []);

    // en el select solo salen los productos que todavia no estan en la receta
    const used = new Set(value.map((item) => item.productId));
    const options = products
        .filter((p) => !used.has(p.id))
        .map((p) => ({ id: p.id, label: p.status === "Disponible" ? p.name : `${p.name} (${p.status})` }));

    const qty = Number(quantity);
    const canAdd = productId && Number.isInteger(qty) && qty > 0;

    const add = () => {
        if (!canAdd) return;
        const product = products.find((p) => p.id === productId);
        onChange([...value, { productId, name: product?.name ?? productId, quantity: qty }]);
        setProductId("");
        setQuantity("1");
    };

    const changeQty = (id, next) => {
        const n = Math.max(1, Math.min(9999, Number(next.replace(/\D/g, "")) || 1));
        onChange(value.map((item) => (item.productId === id ? { ...item, quantity: n } : item)));
    };

    return (
        <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_7rem_auto] gap-3 items-end [&_.w-80]:w-full">
                <Select
                    label="Producto del inventario"
                    htmlFor="recipe-product"
                    value={productId}
                    options={options}
                    onChange={(e) => setProductId(e.target.value)}
                    placeholder={products.length ? "Elige un producto" : "No hay productos"}
                    fullWidth
                />
                <Input
                    label="Unidades"
                    htmlFor="recipe-qty"
                    type="text"
                    inputMode="numeric"
                    fullWidth
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value.replace(/\D/g, ""))}
                />
                <div className="[&_button]:h-14 [&_button]:w-full [&_button]:whitespace-nowrap">
                    <Button type="button" variant="contorno" size="md" onClick={add} disabled={!canAdd}>
                        <Plus size={16} />
                        Agregar
                    </Button>
                </div>
            </div>

            {value.length > 0 ? (
                <ul className="divide-y divide-bd-s100 rounded-m3-sm border border-bd-s100">
                    {value.map((item) => (
                        <li key={item.productId} className="flex items-center gap-3 px-3 py-2">
                            <span className="flex-1 min-w-0 truncate text-m3-body-large text-br-s950">{item.name}</span>
                            <input
                                aria-label={`Unidades de ${item.name}`}
                                inputMode="numeric"
                                value={item.quantity}
                                onChange={(e) => changeQty(item.productId, e.target.value)}
                                className="w-16 h-10 rounded-m3-xs border border-bd-s400 bg-bg-w px-2 text-center text-br-s950 focus:outline-none focus:ring-2 focus:ring-m3-focus"
                            />
                            <button
                                type="button"
                                aria-label={`Quitar ${item.name} de la receta`}
                                onClick={() => onChange(value.filter((x) => x.productId !== item.productId))}
                                className="m3-state grid place-items-center h-10 w-10 rounded-m3-full text-m3-error"
                            >
                                <Trash2 size={18} />
                            </button>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-m3-body-medium text-br-s800">Sin receta: al cobrar no se descuenta nada del inventario.</p>
            )}
            {error && <span className="self-start rounded-m3-xs bg-m3-error-container px-2 py-0.5 text-m3-on-error-container font-medium text-sm">{error}</span>}
        </div>
    );
}

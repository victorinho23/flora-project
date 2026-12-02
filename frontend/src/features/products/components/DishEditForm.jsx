// src/features/products/components/DishEditForm.jsx
// Formulario para actualizar un platillo; se abre como ventana desde el listado del menu (ya no es pagina aparte)
// igual que el de crear: datos a la izquierda y la foto a la derecha (se ve la actual hasta que elijan otra)
// dish: platillo ya cargado con su receta; onDone(id): despues de guardar; onCancel: cerrar la ventana
// onManageCategories: abrir categorias; categoriesKey: cambia cuando se editaron las categorias
import { useState, useEffect } from "react";
import { Plus } from "lucide-react";
import { Input, Select, Button, Imageinput, Textarea, ToggleSwitch } from "@/shared";
import { getDishCategories } from "@/services/selectServices";
import { dishUpdateSchema } from "@/shared/schemas/disheSchema.js";
import { showSuccesAlert, showUnexpectedErrorAlert, showConfirmAlert } from "@/shared/services/alertService";
import { updateDish } from "../services/dishService";
import { useAccess } from "@/features/auth/services/accessService";
import RecipeEditor from "./RecipeEditor";

export function DishEditForm({ dish, onDone, onCancel, onManageCategories, categoriesKey = 0 }) {
    const can = useAccess();
    const [errors, setErrors] = useState({});
    const [categories, setCategories] = useState([]);

    // Estado del formulario precargado con los datos actuales del platillo
    const [formData, setFormData] = useState({
        dishName: dish.name ?? "",
        dishPrice: dish.price != null ? String(dish.price) : "",
        dishCategory: dish.category_id != null ? String(dish.category_id) : "",
        dishDescription: dish.description ?? "",
        dishImage: [],
        isEnabled: dish.is_active ?? true,
    });
    // receta actual del platillo (lo que se descuenta del inventario al cobrar)
    const [recipe, setRecipe] = useState(dish.recipe ?? []);

    // Actualiza el campo que cambio
    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    // Habilita o inhabilita el platillo pidiendo confirmacion (se guarda con el resto)
    const toggleEnabled = async () => {
        const next = !formData.isEnabled;
        const result = await showConfirmAlert({
            title: `¿Deseas ${next ? "habilitar" : "inhabilitar"} el platillo?`,
            text: "El cambio se aplicará al guardar.",
            confirmButtonText: next ? "Habilitar" : "Inhabilitar",
        });
        if (!result.isConfirmed) return;
        setFormData((prev) => ({ ...prev, isEnabled: next }));
    };

    // Valida, pide confirmacion y guarda; el backend revisa el nombre repetido en la categoria
    const handleSubmit = async (e) => {
        e.preventDefault();

        const result = dishUpdateSchema.safeParse(formData);
        if (!result.success) {
            const fieldErrors = {};
            result.error.issues.forEach((issue) => {
                fieldErrors[issue.path[0]] = issue.message;
            });
            setErrors(fieldErrors);
            return;
        }
        setErrors({});

        const confirmation = await showConfirmAlert({
            title: `¿Guardar los cambios de ${result.data.dishName}?`,
            text: "Se actualizará el platillo en el menú.",
            confirmButtonText: "Guardar cambios",
        });
        if (!confirmation.isConfirmed) return;

        try {
            await updateDish(dish.id, { ...formData, recipe: JSON.stringify(recipe.map(({ productId, quantity }) => ({ productId, quantity }))) });
            await showSuccesAlert({
                title: "Menú actualizado",
                text: "El menú ha sido actualizado correctamente",
                timer: 3000,
            });
            onDone?.(dish.id);
        } catch (error) {
            if (error.field) setErrors({ [error.field]: error.message });
            await showUnexpectedErrorAlert({ text: error.message, timer: 3000 });
        }
    };

    // Carga las categorias del select (y otra vez si se cambiaron en su ventana)
    useEffect(() => {
        getDishCategories().then(setCategories);
    }, [categoriesKey]);

    const price = Number(formData.dishPrice) || 0;

    return (
        <form
            onSubmit={handleSubmit}
            noValidate
            className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_24rem] gap-8 items-stretch [&_.w-80]:w-full [&_textarea]:h-28"
        >
            <div className="flex flex-col gap-5 min-w-0">
                <Input
                    type="text"
                    name="dishName"
                    label="Nombre del platillo"
                    placeholder="Ej: Pizza hawaiana mediana"
                    htmlFor="dish-edit-name"
                    variant="latte"
                    value={formData.dishName}
                    onChange={handleChange}
                    error={errors.dishName}
                    maxLength={60}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                    <div className="flex flex-col gap-1">
                        <Input
                            type="text"
                            inputMode="numeric"
                            name="dishPrice"
                            label="Precio (COP)"
                            placeholder="Ej: 18000"
                            htmlFor="dish-edit-price"
                            variant="latte"
                            value={formData.dishPrice}
                            onChange={(e) => handleChange({ target: { name: "dishPrice", value: e.target.value.replace(/\D/g, "") } })}
                            error={errors.dishPrice}
                        />
                        <p className="text-m3-body-small text-br-s800" aria-live="polite">
                            {price ? <>Se verá como <b>${price.toLocaleString("es-CO")}</b></> : "Solo números, sin puntos"}
                        </p>
                    </div>
                    <div className="flex flex-col gap-1">
                        <Select
                            label="Categoría"
                            name="dishCategory"
                            value={formData.dishCategory}
                            htmlFor="dish-edit-category"
                            options={categories}
                            onChange={handleChange}
                            error={errors.dishCategory}
                            variant="latte"
                        />
                        {can("menu_agregar") && onManageCategories && (
                            <Button type="button" onClick={onManageCategories} variant="enlace">
                                <Plus size={16} />
                                Gestionar categorías
                            </Button>
                        )}
                    </div>
                </div>
                <div className="flex flex-col gap-1">
                    <Textarea
                        name="dishDescription"
                        label="Descripción (opcional)"
                        placeholder="Ingredientes, tamaño, acompañamientos..."
                        htmlFor="dish-edit-description"
                        variant="latte"
                        value={formData.dishDescription}
                        onChange={handleChange}
                        error={errors.dishDescription}
                        maxLength={300}
                    />
                    <p className={`self-end text-m3-body-small ${formData.dishDescription.length > 280 ? "text-m3-error font-semibold" : "text-br-s800"}`}>
                        {formData.dishDescription.length} / 300
                    </p>
                </div>
                <div className="flex flex-col gap-2">
                    <span className="text-sm font-semibold text-br-s900">Receta (opcional)</span>
                    <RecipeEditor value={recipe} onChange={setRecipe} error={errors.recipe} />
                </div>
                {/* prender o apagar el platillo en la carta */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-m3-md border border-bd-s100 px-4 py-3">
                    <p className="text-m3-body-medium text-br-s800 max-w-md">
                        {formData.isEnabled ? "Visible en la carta y se puede pedir en las órdenes." : "Oculto: no aparece en la carta ni se puede pedir."}
                    </p>
                    <ToggleSwitch
                        checked={formData.isEnabled}
                        onChange={toggleEnabled}
                        label={formData.isEnabled ? "Habilitado" : "Deshabilitado"}
                    />
                </div>
                <div className="mt-auto flex flex-wrap justify-end gap-3 pt-5 border-t border-bd-s100">
                    <Button variant="contorno" size="md" type="button" onClick={onCancel}>
                        Cancelar
                    </Button>
                    <Button variant="espresso" size="md" type="submit">
                        Guardar cambios
                    </Button>
                </div>
            </div>

            <div className="flex flex-col gap-2 min-h-80">
                <span className="text-sm font-semibold text-br-s900">Foto del plato</span>
                <div className="flex-1">
                    <div className="w-full h-full [&>div]:w-full [&>div]:h-full [&_.border-dashed]:w-full [&_.border-dashed]:shrink [&_.border-dashed]:h-full [&_.border-dashed]:min-h-72 [&_.border-dashed]:rounded-m3-xl">
                        <Imageinput
                            value={formData.dishImage}
                            onChange={(files) => setFormData((prev) => ({ ...prev, dishImage: files }))}
                            currentUrl={dish.image || undefined}
                            multiple={false}
                            variant="latte"
                            formats={["png", "jpg", "jpeg", "webp"]}
                            maxSizeMB={15}
                        />
                    </div>
                </div>
                <p className="text-m3-body-small text-br-s800">Si no eliges otra foto se conserva la actual.</p>
                {errors.dishImage && (
                    <span className="self-start rounded-m3-xs bg-m3-error-container px-2 py-0.5 text-m3-on-error-container font-medium text-sm">{errors.dishImage}</span>
                )}
            </div>
        </form>
    );
}

export default DishEditForm;

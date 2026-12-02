// src/features/products/components/CreateDishsForm.jsx
// Formulario para agregar un platillo al menu; se abre como ventana desde el listado del menu
// onDone(id): que hacer cuando se guarda (el listado abre el detalle del nuevo platillo)
// onCancel: cerrar la ventana; onManageCategories: abrir la ventana de categorias
// categoriesKey: cambia cuando se editaron las categorias, para volver a cargarlas en el select
import { useState, useEffect } from "react";
import { Input, Select, Button, Imageinput, Textarea } from "@/shared";
import { Plus } from "lucide-react";
import { getDishCategories } from "@/services/selectServices";
import { dishSchema } from "../../../shared/schemas/disheSchema";
import { showSuccesAlert, showUnexpectedErrorAlert, showConfirmAlert } from "@/shared/services/alertService";
import { createDish } from "../services/dishService";
import { useAccess } from "@/features/auth/services/accessService";
import RecipeEditor from "./RecipeEditor";


export default function CreateDishsForm({ onDone, onCancel, onManageCategories, categoriesKey = 0 }) {

    const [errors, setErrors] = useState({});
    const [categories, setCategories] = useState([]);

    // Estado del formulario, el platillo queda habilitado por defecto
    const [formData, setFormData] = useState({
        dishName: "",
        dishPrice: "",
        dishCategory: "",
        dishDescription: "",
        dishImage: [],
        isEnabled: true,
    });
    // productos que gasta el plato, se descuentan del inventario al cobrar
    const [recipe, setRecipe] = useState([]);

    // Actualiza el campo que cambio
    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: value,
        }));
    };

    // Valida el formulario, revisa que no se repita el nombre en la categoria y confirma el registro
    const handleSubmit = async (e) => {
        e.preventDefault();

        const result = dishSchema.safeParse(formData);

        if (!result.success) {
            const fieldErrors = {};
            result.error.issues.forEach((issue) => {
                fieldErrors[issue.path[0]] = issue.message;
            });
            setErrors(fieldErrors);
            return;
        }

        setErrors({});

        // confirmacion antes de agregar el platillo al menu
        const confirmation = await showConfirmAlert({
            title: `¿Agregar ${result.data.dishName ?? "el platillo"} al menú?`,
            text: "Aparecerá en el menú y al tomar órdenes.",
            confirmButtonText: "Agregar platillo",
        });
        if (!confirmation.isConfirmed) return;

        try {
            // El backend revisa que no se repita el nombre en la misma categoria
            const response = await createDish({ ...formData, recipe: JSON.stringify(recipe.map(({ productId, quantity }) => ({ productId, quantity }))) });
            await showSuccesAlert({
                title: "Platillo registrado",
                text: "El platillo fue registrado correctamente",
                timer: 3000,
            });
            onDone?.(response.dishId);
        } catch (error) {
            console.log("Error: ", error.message);
            if (error.field) setErrors({ [error.field]: error.message });
            await showUnexpectedErrorAlert({
                text: error.message,
                timer: 3000,
            });
        }
    };

    const can = useAccess();

    const price = Number(formData.dishPrice) || 0;

    // Carga las categorias del select (y otra vez si se cambiaron en su ventana)
    useEffect(() => {
        getDishCategories().then(setCategories);
    }, [categoriesKey]);


    return (
        // datos a la izquierda y la foto grande a la derecha, las dos columnas del mismo alto;
        // el cuadro de la foto esta vacio hasta que se carga y la foto lo llena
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
                        htmlFor="dish-name"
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
                            htmlFor="dish-price"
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
                            htmlFor="dishCategory"
                            options={categories}
                            onChange={handleChange}
                            error={errors.dishCategory}
                            variant="latte"
                        />
                        {can("menu_agregar") && onManageCategories && (
                            <Button
                                type="button"
                                onClick={onManageCategories}
                                className="m3-state self-start flex items-center gap-1 px-3 py-1.5 rounded-m3-full text-m3-label-large font-semibold text-br-t950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-focus"
                                variant="enlace"
                            >
                                <Plus size={16} />
                                Gestionar categorías
                            </Button>
                        )}
                    </div>
                </div>
                <div className="flex flex-col gap-1">
                        <Textarea
                            name="dishDescription"
                            label="Descripción"
                            placeholder="Ingredientes, tamaño, acompañamientos..."
                            htmlFor="dish-description"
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
                <div className="mt-auto flex flex-wrap justify-end gap-3 pt-5 border-t border-bd-s100">
                    <Button variant="contorno" size="md" type="button" onClick={onCancel}>
                        Cancelar
                    </Button>
                    <Button variant="espresso" size="md" type="submit">
                        Guardar plato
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
                            multiple={false}
                            variant="latte"
                            formats={["png", "jpg", "jpeg", "webp"]}
                            maxSizeMB={15}
                        />
                    </div>
                </div>
                {errors.dishImage && (
                        <span className="self-start rounded-m3-xs bg-m3-error-container px-2 py-0.5 text-m3-on-error-container font-medium text-sm">{errors.dishImage}</span>
                    )}
            </div>
        </form>
    );
}

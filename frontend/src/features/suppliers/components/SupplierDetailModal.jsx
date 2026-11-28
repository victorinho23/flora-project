
// src/features/users/components/SupplierDetailModal.jsx
// Modal para ver la ficha de un proveedor desde la tabla
import { Truck, Mail, Phone, ShoppingCart } from "lucide-react";
import { DetailModal, Button } from "@/shared";

// onPurchase(supplier): abre la ventana de registrar compra con este proveedor ya elegido
export default function SupplierDetailModal({ supplier, onClose, onEdit, onPurchase }) {

    // Si no hay proveedor seleccionado el modal no se muestra
    if (!supplier) return null;

    // Soporta los dos formatos de datos de proveedores que hay en el proyecto
    const name = supplier.providername ?? supplier.companyName;
    const email = supplier.provideremail ?? supplier.email;
    const phone = supplier.providerphone ?? supplier.phone;
    // Productos asociados ordenados alfabeticamente
    // el backend ya los manda con nombre y estado en productList
    const products = (supplier.productList ?? [])
        .map((item) => ({ ...item, status: item.status ?? "Desconocido" }))
        .sort((a, b) => a.name.localeCompare(b.name));

    return (
        <DetailModal
            open
            onClose={onClose}
            icon={Truck}
            title="Detalle del proveedor"
            subtitle={`Proveedor #${supplier.id}`}
            onEdit={onEdit && (() => onEdit(supplier))}
        >
                    <div className="border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3 sm:col-span-2 [&>div]:break-all">
                        <p className="text-sm font-medium text-br-s800 mb-1">Nombre</p>
                        <div className="text-base font-semibold text-br-s950 break-words">{name}</div>
                    </div>

                    {supplier.nit && <div className="border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3 [&>div]:break-all">
                        <p className="text-sm font-medium text-br-s800 mb-1">{supplier.documentType ? `Documento (${supplier.documentType})` : "NIT"}</p>
                        <div className="text-base font-semibold text-br-s950 break-words">{supplier.nit}</div>
                    </div>}
                    {supplier.contactName && <div className="border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3 [&>div]:break-all">
                        <p className="text-sm font-medium text-br-s800 mb-1">Contacto</p>
                        <div className="text-base font-semibold text-br-s950 break-words">{supplier.contactName}</div>
                    </div>}

                    <div className="border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3 [&>div]:break-all">
                        <p className="text-sm font-medium text-br-s800 mb-1">Correo electrónico</p>
                        <div className="text-base font-semibold text-br-s950 break-words">
                            {email && (
                                <a href={`mailto:${email}`} className="inline-flex items-center gap-2 hover:text-br-t900 transition-colors">
                                    <Mail size={16} />
                                    {email}
                                </a>
                            )}
                        </div>
                    </div>

                    <div className="border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3 [&>div]:break-all">
                        <p className="text-sm font-medium text-br-s800 mb-1">Teléfono</p>
                        <div className="text-base font-semibold text-br-s950 break-words">
                            {phone && (
                                <a href={`tel:${phone}`} className="inline-flex items-center gap-2 hover:text-br-t900 transition-colors">
                                    <Phone size={16} />
                                    {phone}
                                </a>
                            )}
                        </div>
                    </div>

                    {supplier.category && <div className="border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3 [&>div]:break-all">
                        <p className="text-sm font-medium text-br-s800 mb-1">Categoría</p>
                        <div className="text-base font-semibold text-br-s950 break-words">{supplier.category}</div>
                    </div>}

                    {supplier.isActive !== undefined && (
                        <div className="border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3 [&>div]:break-all">
                            <p className="text-sm font-medium text-br-s800 mb-1">Estado</p>
                            <div className="text-base font-semibold text-br-s950 break-words">
                                <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-semibold ${supplier.isActive ? "bg-m3-success-container text-m3-success" : "bg-m3-error-container text-m3-on-error-container"}`}>
                                    <span className={`h-2 w-2 rounded-full ${supplier.isActive ? "bg-m3-success" : "bg-m3-error"}`} />
                                    {supplier.isActive ? "Habilitado" : "Inhabilitado"}
                                </span>
                            </div>
                        </div>
                    )}

                    {supplier.address && <div className="border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3 sm:col-span-2 [&>div]:break-all">
                        <p className="text-sm font-medium text-br-s800 mb-1">Dirección</p>
                        <div className="text-base font-semibold text-br-s950 break-words">{supplier.address}</div>
                    </div>}

                    {supplier.products && (
                        <div className="border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3 sm:col-span-2">
                            <p className="text-sm font-medium text-br-s800 mb-1">Productos que suministra</p>
                            <div className="text-base font-semibold text-br-s950 break-words">
                                {products.length ? (
                                    <div className="flex flex-wrap gap-2 pt-1">
                                        {products.map((product) => (
                                            <span key={product.id} className="inline-flex items-center gap-2 rounded-full border border-bd-s300 bg-bg-w px-3 py-1 text-sm">
                                                {product.name}
                                                {product.status !== "Disponible" && (
                                                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-semibold bg-m3-error-container text-m3-on-error-container">
                                                        <span className="h-2 w-2 rounded-full bg-m3-error" />
                                                        Inhabilitado ({product.status})
                                                    </span>
                                                )}
                                            </span>
                                        ))}
                                    </div>
                                ) : "Sin productos asociados"}
                            </div>
                        </div>
                    )}

                    {supplier.observations !== undefined && (
                        <div className="border border-bd-s100 border-l-4 border-l-bd-t800 bg-linear-120 from-bg-t50 to-bg-w shadow-m3-1 rounded-m3-md px-4 py-3 sm:col-span-2">
                            <p className="text-sm font-medium text-br-s800 mb-1">Observaciones internas</p>
                            <div className="text-base font-semibold text-br-s950 break-words">{supplier.observations}</div>
                        </div>
                    )}
            {onPurchase && supplier.isActive !== false && (
                <div className="sm:col-span-2 flex justify-end">
                    <Button size="md" variant="contorno" type="button" onClick={() => onPurchase(supplier)}>
                        <ShoppingCart size={16} />
                        Registrar compra
                    </Button>
                </div>
            )}
        </DetailModal>
    );
}

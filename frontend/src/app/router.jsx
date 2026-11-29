import { lazy } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { AuthLayout } from "@/shared";
import ProtectedRoute from "../shared/components/auth/ProtectedRoute";
import { ADMIN_ONLY } from "@/features/auth/services/accessService";

// este archivo no es un componente, solo arma las rutas: la regla de recarga rapida no aplica aqui
/* eslint-disable react-refresh/only-export-components */
// cada pagina se descarga solo cuando alguien entra a ella (antes se bajaba toda la app de una, 1.6 MB):
// el login entra de una y el resto llega por partes; la carta del QR baja casi nada para el cliente
const UsersCreateLayout = lazy(() => import("../shared/layouts/UsersCreateLayout"));
const UserListPage = lazy(() => import("../features/users/pages/UserListPage"));
const HomePage = lazy(() => import("../features/home/components/pages/HomePage"));
const SuppliersListPage = lazy(() => import("@/features/suppliers/pages/SuppliersListPage"));
const MenuListPage = lazy(() => import("@/features/products/pages/MenuListPage"));
const OrderListPage = lazy(() => import("@/features/orders/pages/OrderListPage"));
const PublicMenuPage = lazy(() => import("@/features/products/pages/PublicMenuPage"));
const OrdersLayout = lazy(() => import("../shared/layouts/OrdersLayout"));
const OrderEditLayout = lazy(() => import("../shared/layouts/OrderEditLayout"));
const UserEditLayout = lazy(() => import("../shared/layouts/UserEditLayout"));
const PermissionsLayout = lazy(() => import("../shared/layouts/PermissionLayout"));
const InventoryListPage = lazy(() => import("../features/inventory/pages/InventoryListPage"));
const InventoryRegisterForm = lazy(() => import("../features/inventory/components/InventoryRegisterForm"));
const SupplierRegisterForm = lazy(() => import("../features/suppliers/components/SupplierRegisterForm"));
const TablesSettingsPage = lazy(() => import("../features/settings/pages/TablesSettingsPage"));


const router = createBrowserRouter([
    {
        path: "/",
        element: <Navigate to="/auth" replace />
    },

    {
        path: "/auth",
        element: <AuthLayout/>,
    },
    {
        // carta digital de los clientes (QR de la mesa): no pide sesion
        path: "/carta/:mesa?",
        element: <PublicMenuPage/>,
    },
    {
        path: "/home",
        element: <ProtectedRoute><HomePage/></ProtectedRoute>,
    },
   {
        path: "/userCreate",
        element: <ProtectedRoute permission="usuarios_crear"><UsersCreateLayout/></ProtectedRoute>,
        children: [

            {index: true,},
            // {path: "/dashboard/auth", element: <h1>Hello2</h1>},
            {path: "userList", element: <UserListPage/>},
            // {path: "userModify", element: <UserModify/>},

        ],
    },
    {
        path: "/userEdit",
        element: <ProtectedRoute permission="usuarios_actualizar"><UserEditLayout/></ProtectedRoute>,
    },
    {
        path: "/userList",
        element: <ProtectedRoute permission="usuarios_listar"><UserListPage/></ProtectedRoute>,
    },
     {
        path: "/listMenu",
        element: <ProtectedRoute permission="menu_listar"><MenuListPage/></ProtectedRoute>,
    },
    {
        path: "/settings",
        // Configuracion: solo administrador y superusuario (el mesero ve el mapa desde las ordenes)
        element: <ProtectedRoute permission={ADMIN_ONLY}><TablesSettingsPage/></ProtectedRoute>,
    },
    {
        path: "/orderList",
        element: <ProtectedRoute permission="ordenes_listar"><OrderListPage/></ProtectedRoute>,
    },
    {
        path: "/suppliersCreate",
        element: <ProtectedRoute permission="proveedores_registrar"><SupplierRegisterForm/></ProtectedRoute>,
    },
    {
        path: "/listSuppliers",
        element: <ProtectedRoute permission="proveedores_listar"><SuppliersListPage/></ProtectedRoute>,
    },
    {
        path: "/createOrders",
        element: <ProtectedRoute permission="ordenes_crear"><OrdersLayout/></ProtectedRoute>,
    },
       {
        path: "/orderEdit/:id",
        element: <ProtectedRoute permission="ordenes_actualizar"><OrderEditLayout/></ProtectedRoute>,
    },
        {
        path: "/permissions",
        element: <ProtectedRoute permission="permisos_gestionar"><PermissionsLayout/></ProtectedRoute>,
    },
    

    {
        path: "/createInventory",
        element: <ProtectedRoute permission="inventario_crear"><InventoryRegisterForm/></ProtectedRoute>,
    },
    {
        path: "/editSupplier",
        element: <ProtectedRoute permission="proveedores_actualizar"><SupplierRegisterForm/></ProtectedRoute>,
    },
    {
        path: "/editInventory",
        element: <ProtectedRoute permission="inventario_actualizar"><InventoryRegisterForm/></ProtectedRoute>,
    },
    {
        path: "/listInventory",
        element: <ProtectedRoute permission="inventario_listar"><InventoryListPage/></ProtectedRoute>,
    },
    

    


]);

export default router;




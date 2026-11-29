import { useState, useEffect } from "react";
import { Menu, Moon, Sun, ArrowLeft, Bell, X, PackageX, PackageMinus, CalendarClock, HandPlatter, Receipt, ChefHat } from "lucide-react";
import {
  IconButton,
  Dropdown,
  DropdownTrigger,
  DropdownContent,
  DropdownItem,
  SearchField,
  Button,
} from "@/shared";
import { Link, useLocation, useNavigate } from "react-router-dom";
import logo from "@/assets/icons/flora-icon.webp";
import { useAccess, ADMIN_ONLY } from "@/features/auth/services/accessService";
import { showConfirmAlert } from "@/shared/services/alertService";
import ProfileModal from "@/features/users/components/ProfileModal";
import { useLowStock, expiresText } from "@/features/inventory/services/stockAlertService";
import { useTableCalls, attendCall, acceptCall, callText, closeCallMap, useCallFocus, useWaiterStatus, statusText } from "@/features/orders/services/tableCallService";
import TablePickerModal from "@/features/orders/components/TablePickerModal";
import OrderDetailModal from "@/features/orders/components/OrderDetailModal";
import { getOrderById } from "@/features/orders/services/orderService";
import { showErrorAlert } from "@/shared/services/alertService";
import { useTheme, setThemePreference } from "@/shared/services/themeService";


// Secciones de la barra de navegacion y todas las rutas que pertenecen a cada una
// (listado, crear, ver, editar). Asi la seccion queda marcada aunque estes dentro de un formulario
// alt: si la persona no puede ver el listado pero si crear (permiso individual), la seccion la lleva al formulario
const navigationLinks = [
  { to: "/home", label: "Inicio", routes: ["home"] },
  { to: "/userList", permission: "usuarios_listar", alt: [["usuarios_crear", "/userCreate"]], label: "Usuarios", routes: ["userList", "userCreate", "userEdit"] },
  { to: "/listSuppliers", permission: "proveedores_listar", alt: [["proveedores_registrar", "/suppliersCreate"]], label: "Proveedores", routes: ["listSuppliers", "suppliersCreate", "editSupplier"] },
  { to: "/listMenu", permission: "menu_listar", label: "Menú", routes: ["listMenu"] },
  { to: "/orderList", permission: "ordenes_listar", alt: [["ordenes_crear", "/createOrders"]], label: "Órdenes", routes: ["orderList", "createOrders", "orderEdit"] },
  { to: "/listInventory", permission: "inventario_listar", alt: [["inventario_crear", "/createInventory"]], label: "Inventario", routes: ["listInventory", "createInventory", "editInventory"] },
  { to: "/permissions", permission: "permisos_gestionar", label: "Permisos", routes: ["permissions"] },
  { to: "/settings", permission: ADMIN_ONLY, label: "Configuración", routes: ["settings"] },
];

// Destinos del buscador de la barra: modulos y acciones frecuentes, con palabras parecidas
// (asi "pedido", "comanda" o "carta" tambien encuentran lo que buscas)
const searchTargets = [
  { label: "Órdenes", to: "/orderList", permission: "ordenes_listar", words: "ordenes pedidos comandas mesas" },
  { label: "Cocina", to: "/orderList", state: { openKitchen: true }, permission: "ordenes_listar", words: "cocina comandas preparar chef pendientes" },
  { label: "Cierre de caja", to: "/orderList", state: { openCashClose: true }, permission: "ordenes_reporte", words: "cierre caja cuadre ventas dia efectivo pagos" },
  { label: "Nueva orden", to: "/createOrders", permission: "ordenes_crear", words: "nueva orden pedido tomar comanda mesa" },
  { label: "Menú", to: "/listMenu", permission: "menu_listar", words: "menu carta platos platillos comida" },
  { label: "Crear platillo", to: "/listMenu", state: { createDish: true }, permission: "menu_agregar", words: "crear nuevo plato platillo agregar menu" },
  { label: "Categorías del menú", to: "/listMenu", state: { openCategories: true }, permission: "menu_listar", words: "categorias tipos secciones carta" },
  { label: "Inventario", to: "/listInventory", permission: "inventario_listar", words: "inventario productos stock existencias bodega lotes" },
  { label: "Nuevo producto", to: "/createInventory", permission: "inventario_crear", words: "nuevo producto inventario registrar insumo" },
  { label: "Proveedores", to: "/listSuppliers", permission: "proveedores_listar", words: "proveedores compras distribuidores" },
  { label: "Nuevo proveedor", to: "/suppliersCreate", permission: "proveedores_registrar", words: "nuevo proveedor registrar" },
  { label: "Usuarios", to: "/userList", permission: "usuarios_listar", words: "usuarios empleados meseros personal" },
  { label: "Nuevo usuario", to: "/userCreate", permission: "usuarios_crear", words: "nuevo usuario empleado mesero registrar" },
  { label: "Permisos", to: "/permissions", permission: "permisos_gestionar", words: "permisos roles grupos accesos" },
  { label: "Configuración · Mesas", to: "/settings", permission: ADMIN_ONLY, words: "configuracion ajustes mesas crear mesa zonas capacidad" },
  { label: "Mi perfil", to: "/home", state: { openProfile: true }, words: "mi perfil cuenta datos" },
  { label: "Inicio", to: "/home", words: "inicio home principal" },
];

// Diccionario ruta -> seccion, se arma una sola vez al cargar el archivo
// asi saber en que seccion estoy es una busqueda directa, no recorre la lista en cada render
const sectionByRoute = Object.fromEntries(
  navigationLinks.flatMap((link) => link.routes.map((route) => [route, link.to]))
);

// /orderEdit/12 -> "orderEdit"
const sectionOf = (pathname) => sectionByRoute[pathname.split("/")[1]];

// quita tildes y mayusculas para que "ordenes" encuentre "Órdenes"
const normalize = (text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Fondo con la foto de cada pagina, se usa en las variantes foto y banda
const navigationBackground = "text-bg-w bg-bg-s950 bg-cover bg-center bg-[linear-gradient(110deg,color-mix(in_srgb,var(--color-bg-s950)_82%,transparent)_0%,color-mix(in_srgb,var(--color-bg-s900)_84%,transparent)_55%,color-mix(in_srgb,var(--color-bg-t950)_88%,transparent)_100%),var(--foto)]";

// backSide se deja por compatibilidad, pero en Material 3 volver siempre va a la izquierda del titulo
export default function Navbar({ variant = "default", image, icon: Icon, avatar, title, subtitle, onBack, actions, navigation = false, className = "" }){

  const location = useLocation();
  const { pathname } = location;
  const navigate = useNavigate();
  const currentSection = sectionOf(pathname);

  // cerrar sesion se confirma; al volver al login la sesion se borra
  const confirmLogout = async () => {
    const result = await showConfirmAlert({
      title: "¿Cerrar sesión?",
      text: "Tendrás que volver a escribir tu correo y contraseña para entrar.",
      confirmButtonText: "Cerrar sesión",
    });
    if (result.isConfirmed) navigate("/auth");
  };

  // solo se muestran los modulos que la persona puede abrir (el admin los ve todos)
  const can = useAccess();
  // secciones que puede abrir: con el permiso del listado, o si no, con el de crear (va directo al formulario)
  const allowedLinks = navigationLinks.flatMap((link) => {
    if (can(link.permission)) return [link];
    const other = link.alt?.find(([permission]) => can(permission));
    return other ? [{ ...link, to: other[1], section: link.to }] : [];
  });

  // Tema actual y cambio entre claro y oscuro guardando la preferencia
  // Mi perfil se abre en ventana; al volver de editar la propia cuenta llega openProfile para abrirla de una
  const [profileOpen, setProfileOpen] = useState(Boolean(location.state?.openProfile));

  // el sol/luna cambia al contrario del tema que se ve (y deja de estar en automatico); en Mi perfil se puede volver a automatico
  const { theme } = useTheme();
  const toggleTheme = () => setThemePreference(theme === "dark" ? "light" : "dark");

  // notificaciones de existencias bajas: se revisan solas en cualquier pantalla (sale un aviso si hay productos nuevos
  // por acabarse) y la campana del inicio abre el panel con todas. Desde el aviso, "Ver" lleva al inicio con el panel abierto
  const [noticesOpen, setNoticesOpen] = useState(false);
  const openNotices = () => {
    if (variant === "default" || (variant === "foto" && navigation)) setNoticesOpen(true);
    else navigate("/home", { state: { openNotifications: true } });
  };
  const stockNotices = useLowStock(openNotices);
  // llamados de las mesas (carta del QR) van primero en la campana porque son lo mas urgente
  const tableCalls = useTableCalls();
  // si es mesero: disponible, tomando un pedido o atendiendo una mesa (lo ve en la campana)
  const waiterStatus = useWaiterStatus();
  const lowStock = [...tableCalls.map((call) => ({ ...call, kind: "call", key: `call-${call.id}` })), ...stockNotices];

  // llamado abierto en el mapa (desde el aviso o la campana) y la orden que se abre desde ahi
  // asi el mesero, en la pantalla que este, ve donde queda la mesa y la atiende sin perderse
  const callFocus = useCallFocus();
  const [mapOrder, setMapOrder] = useState(null);
  // si la mesa pidio la cuenta, la orden se abre directo en el cobro
  const [payNow, setPayNow] = useState(false);
  const openMapOrder = (id) => getOrderById(id).then(setMapOrder).catch((err) => showErrorAlert({ title: "No se pudo abrir la orden", text: err.message, confirmButtonText: "Entendido", timer: 4000 }));
  const pickFromCall = (table, order) => {
    const call = callFocus;
    closeCallMap();
    // si va a la mesa por el llamado, el llamado queda atendido
    if (call) attendCall(call.id).catch(() => {});
    setPayNow(call?.type === "CUENTA");
    if (order) openMapOrder(order.id);
    else navigate("/createOrders", { state: { tableNumber: String(table) } });
  };
  const callMap = (
    <>
      <TablePickerModal
        open={Boolean(callFocus)}
        onClose={closeCallMap}
        call={callFocus}
        onPick={pickFromCall}
        canOpenFree={can("ordenes_crear")}
      />
      <OrderDetailModal
        order={mapOrder}
        startPaying={payNow}
        onClose={() => { setMapOrder(null); setPayNow(false); }}
        onEdit={can("ordenes_actualizar") ? (order) => { setMapOrder(null); navigate(`/orderEdit/${order.id}`); } : undefined}
        onChanged={() => { setPayNow(false); return mapOrder && openMapOrder(mapOrder.id); }}
      />
    </>
  );

  // si llegan al inicio desde el aviso ("Ver") el panel ya viene abierto; al cerrarlo se limpia ese aviso
  const showNotices = noticesOpen || Boolean(location.state?.openNotifications);
  const closeNotices = () => {
    setNoticesOpen(false);
    if (location.state?.openNotifications) navigate(pathname, { replace: true, state: null });
  };

  // el panel se cierra con Escape
  useEffect(() => {
    if (!showNotices) return;
    const onKey = (event) => event.key === "Escape" && closeNotices();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });



  // Buscador del inicio: escribes el nombre de un modulo (ej. "ordenes") y te lleva alli
  const [search, setSearch] = useState("");

  const handleSearch = (value) => {
    const query = normalize(value);
    if (!query) return;
    // gana el destino cuyo nombre empieza con lo escrito; si no, el que tenga todas las palabras
    const words = query.split(/\s+/);
    const allowed = searchTargets.filter((target) => can(target.permission));
    const found =
      allowed.find((target) => normalize(target.label).startsWith(query)) ??
      allowed.find((target) => words.every((word) => normalize(`${target.label} ${target.words}`).includes(word)));
    if (found) {
      navigate(found.to, { state: found.state });
      setSearch("");
    }
  };

  const handleClear = () => setSearch("");

    const style = image ? { "--foto": `url(${image})` } : undefined;

    // Opciones de navegacion: la seccion actual queda marcada con el indicador de Material 3
    const links = (navigation || variant === "links") && (
      <div className={`w-full grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-bg-w/30 pt-3 lg:flex lg:w-fit lg:mx-auto lg:items-center lg:gap-1 lg:border-t-0 lg:pt-0 ${variant === "links" ? "lg:mx-0" : "xl:mx-0 xl:shrink-0"}`}>
        {allowedLinks.map((link) => {
          const active = (link.section ?? link.to) === currentSection;
          return (
            <Link
              key={link.to}
              to={link.to}
              aria-current={active ? "page" : undefined}
              className={`m3-state px-4 py-2 rounded-m3-full text-center text-m3-label-large font-semibold whitespace-nowrap transition-colors duration-200 ease-m3-standard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fc-t200 xl:px-3 2xl:px-4 ${active ? "bg-m3-secondary-container text-m3-on-secondary-container" : "text-bg-w border border-bg-w/30 lg:border-transparent"}`}
            >
              {link.label}
            </Link>
          );
        })}
      </div>
    );

    // Boton de volver: siempre arriba a la izquierda, lleva a la pagina "padre" de esta
    const backButton = (size) => (
      <Button
        type="button"
        onClick={onBack}
        className="m3-state shrink-0 flex items-center justify-center w-12 h-12 rounded-m3-full text-bg-w focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fc-t200"
        aria-label="Volver"
        title="Volver"
      >
        <ArrowLeft className={size} />
      </Button>
    );

    // resumen de la campana: cuantos productos bajos y cuantos lotes por vencer
    const callCount = tableCalls.length;
    const lowCount = stockNotices.filter((item) => item.kind !== "expiring").length;
    const expiringCount = stockNotices.length - lowCount;
    const noticeSummary = lowStock.length
      ? [callCount && `${callCount} ${callCount === 1 ? "mesa llamando" : "mesas llamando"}`, lowCount && `${lowCount} ${lowCount === 1 ? "producto bajo" : "productos bajos"}`, expiringCount && `${expiringCount} ${expiringCount === 1 ? "lote por vencer" : "lotes por vencer"}`].filter(Boolean).join(" · ")
      : "Todo está al día";

    // panel lateral de notificaciones (se abre desde la campana del inicio o de la barra de cada modulo)
    const noticesPanel = (
      <>
      {showNotices && (
        <div className="fixed inset-0 z-[60] flex justify-end">
          <button type="button" aria-label="Cerrar notificaciones" onClick={closeNotices} className="absolute inset-0 bg-bg-s950/50 backdrop-blur-[2px] animate-[m3-fade_200ms_var(--md-sys-motion-easing-standard)]" />
          <aside role="dialog" aria-modal="true" aria-labelledby="notices-title" className="relative w-full max-w-md h-full flex flex-col bg-bg-p50 shadow-m3-4 animate-[m3-sheet-in_300ms_var(--md-sys-motion-easing-emphasized-decelerate)]">
            <header className="flex items-center gap-3 px-6 py-5 text-bg-w bg-bg-s950 bg-linear-120 from-bg-s950 via-bg-s800 to-bg-t950">
              <Bell className="w-6 h-6 shrink-0" />
              <div className="flex-1 min-w-0">
                <h2 id="notices-title" className="text-m3-title-large font-bold">Notificaciones</h2>
                <p className="text-m3-body-medium text-br-p100">{noticeSummary}</p>
                {/* el mesero ve si el sistema lo tiene como libre (le llegan los llamados) u ocupado */}
                {waiterStatus && (
                  <p className="mt-1 inline-flex items-center gap-2 text-m3-label-large font-semibold text-bg-w">
                    <span aria-hidden="true" className={`w-2.5 h-2.5 rounded-m3-full ${waiterStatus.status === "DISPONIBLE" ? "bg-green-400" : "bg-bg-t300"}`} />
                    {statusText(waiterStatus)}
                  </p>
                )}
              </div>
              <button type="button" onClick={closeNotices} aria-label="Cerrar" className="m3-state relative w-10 h-10 grid place-items-center rounded-m3-full text-bg-w focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bg-w">
                <X size={20} />
              </button>
            </header>

            <ul className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
              {lowStock.length === 0 && (
                <li className="m-auto flex flex-col items-center gap-3 py-12 text-center text-br-s800">
                  <Bell size={40} className="opacity-50" />
                  <p className="text-m3-body-large">Ninguna mesa está llamando y el inventario está al día.</p>
                </li>
              )}
              {lowStock.map((item) => {
                // una mesa llamando desde la carta del QR
                if (item.kind === "call") {
                  const CallIcon = item.type === "CUENTA" ? Receipt : item.type === "LISTO" ? ChefHat : HandPlatter;
                  return (
                    <li key={item.key} className="flex items-start gap-3 p-4 rounded-m3-lg bg-bg-w border-2 border-bd-t800 shadow-m3-1">
                      <span className="w-10 h-10 shrink-0 grid place-items-center rounded-m3-full bg-bg-t900 text-bg-w">
                        <CallIcon size={20} />
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-m3-title-small font-bold text-br-s950">{callText(item)}</p>
                        <p className="text-m3-body-medium text-br-s800">
                          {new Date(item.createdAt).toLocaleTimeString("es-CO", { timeStyle: "short" })}
                          {item.mineAccepted ? " · vas tú" : item.acceptedBy ? ` · va ${item.acceptedBy}` : item.assignedTo ? ` · avisado a ${item.assignedTo}` : " · avisado a todos"}
                        </p>
                      </div>
                      <div className="flex flex-col gap-2 shrink-0">
                        <Button variant="espresso" size="sm" type="button" onClick={() => { closeNotices(); acceptCall(item); }}>
                          {item.mineAccepted || item.type === "LISTO" ? "Ver mesa" : "Atender"}
                        </Button>
                        <Button variant="contorno" size="sm" type="button" onClick={() => attendCall(item.id).catch(() => {})}>
                          Atendido
                        </Button>
                      </div>
                    </li>
                  );
                }
                // lote vencido o por vencer
                if (item.kind === "expiring") {
                  const expired = item.daysLeft < 0;
                  return (
                    <li key={item.key} className="flex items-start gap-3 p-4 rounded-m3-lg bg-bg-w border border-bd-s100 shadow-m3-1">
                      <span className={`w-10 h-10 shrink-0 grid place-items-center rounded-m3-full ${expired ? "bg-m3-error-container text-m3-on-error-container" : "bg-bg-t100 text-br-t950"}`}>
                        <CalendarClock size={20} />
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-m3-title-small font-bold text-br-s950 truncate">{item.name}</p>
                        <p className="text-m3-body-medium text-br-s800">{item.brand} · {item.id} · lote {item.batch} · {item.quantity} und.</p>
                        <p className={`mt-1 text-m3-body-medium font-semibold ${expired ? "text-m3-error" : "text-br-t950"}`}>{expiresText(item)}</p>
                      </div>
                    </li>
                  );
                }
                const empty = item.quantity === 0;
                const ItemIcon = empty ? PackageX : PackageMinus;
                return (
                  <li key={item.key ?? item.id} className="flex items-start gap-3 p-4 rounded-m3-lg bg-bg-w border border-bd-s100 shadow-m3-1">
                    <span className={`w-10 h-10 shrink-0 grid place-items-center rounded-m3-full ${empty ? "bg-m3-error-container text-m3-on-error-container" : "bg-bg-t100 text-br-t950"}`}>
                      <ItemIcon size={20} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-m3-title-small font-bold text-br-s950 truncate">{item.name}</p>
                      <p className="text-m3-body-medium text-br-s800">{item.brand} · {item.id}</p>
                      <p className={`mt-1 text-m3-body-medium font-semibold ${empty ? "text-m3-error" : "text-br-t950"}`}>
                        {empty ? "Se acabó" : `Quedan ${item.quantity}`} · mínimo {item.minQuantity}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>

            {stockNotices.length > 0 && (
              <footer className="p-4 border-t border-bd-s100">
                <Button variant="espresso" size="w" type="button" onClick={() => { closeNotices(); navigate("/listInventory"); }}>
                  Ir al inventario
                </Button>
              </footer>
            )}
          </aside>
        </div>
      )}

      {callMap}
      </>
    );

    // botones chicos de la barra de los modulos: campana y sol/luna
    const barIconButton = "m3-state relative w-10 h-10 grid place-items-center rounded-m3-full text-bg-w focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fc-t200";

    // Variante links: logo y opciones, como la barra del home pero sin buscador (gestion de permisos)
    if (variant === "links") {
      return (
        <>
        <nav className={`relative z-50 w-full bg-bg-s950 bg-linear-120 from-bg-s950 via-bg-s800 via-55% to-bg-t950 shadow-m3-2 ${className}`}>
          <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-3 lg:py-0 flex flex-col lg:flex-row lg:h-20 items-center justify-center lg:justify-between gap-2 lg:gap-6">
            <Link to="/home" aria-label="Ir al inicio" className="shrink-0">
              <img className="w-24 h-16 sm:w-32 lg:w-40 lg:h-20 object-contain" src={logo} alt="Flora" />
            </Link>
            {links}
          </div>
        </nav>
        {callMap}
        </>
      );
    }

    // Variante foto: encabezado redondeado de los listados
    // con navegacion va en dos pisos: arriba los modulos (y la campana y el tema), abajo el titulo y los botones;
    // asi el titulo y el subtitulo tienen espacio y la barra no se aprieta aunque haya muchos modulos
    if (variant === "foto") {
      const header = (
        // en tablet parada el titulo va arriba y los botones abajo (si van al lado el titulo queda de una palabra por renglon)
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 lg:flex-1">
            {onBack && backButton("w-6 h-6")}
            {Icon && (
              <div className="p-3 rounded-m3-md bg-bg-w/10 ring-1 ring-bd-w/25 shrink-0">
                <Icon size={26} className="text-br-t100" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-m3-headline-small font-bold text-bg-w">{title}</h1>
              {subtitle && <p className="text-m3-body-medium text-bg-w/85">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="grid grid-cols-2 w-full sm:w-auto sm:flex sm:flex-wrap justify-center sm:justify-start lg:justify-end gap-3 shrink-0 [&_button]:whitespace-nowrap max-sm:[&>*]:w-full max-sm:[&_button]:w-full max-sm:[&_button]:px-2 max-sm:[&_button]:text-sm max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 [&:has(>:only-child)]:flex">{actions}</div>}
        </div>
      );

      if (!navigation) {
        return (
          <>
          <nav className={`p-6 bajo:py-3 ${navigationBackground} ${className}`} style={style}>{header}</nav>
          {callMap}
          </>
        );
      }

      return (
        <>
        <nav className={`flex flex-col ${navigationBackground} ${className}`} style={style}>
          {/* piso de arriba: modulos con scroll de lado en pantallas chicas, y a la derecha campana y tema */}
          {/* los modulos van centrados; la campana y el tema quedan fijos a la derecha (por eso el espacio de los lados) */}
          <div className="relative flex items-center justify-center px-4 sm:px-28 py-2 border-b border-bg-w/15 max-sm:pr-24">
            <div className="min-w-0 max-w-full flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {allowedLinks.map((link) => {
                const active = (link.section ?? link.to) === currentSection;
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    aria-current={active ? "page" : undefined}
                    className={`m3-state shrink-0 px-3 py-1.5 rounded-m3-full text-m3-label-large font-semibold whitespace-nowrap transition-colors duration-200 ease-m3-standard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fc-t200 ${active ? "bg-m3-secondary-container text-m3-on-secondary-container" : "text-bg-w/90 hover:text-bg-w"}`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
            <div className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {(can("inventario_listar") || can("ordenes_listar")) && (
                <button type="button" onClick={openNotices} className={barIconButton} aria-label={lowStock.length ? `Notificaciones: ${noticeSummary}` : "Notificaciones"} title="Notificaciones">
                  <Bell size={20} />
                  {lowStock.length > 0 && (
                    <span className="absolute top-1 right-1 min-w-4 h-4 px-1 grid place-items-center rounded-m3-full bg-m3-error text-m3-on-error text-[10px] font-bold leading-none">
                      {lowStock.length > 99 ? "99+" : lowStock.length}
                    </span>
                  )}
                </button>
              )}
              <button type="button" onClick={toggleTheme} className={barIconButton} aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"} title={theme === "dark" ? "Modo claro" : "Modo oscuro"}>
                {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
              </button>
            </div>
          </div>
          {/* piso de abajo: volver, titulo, subtitulo y los botones de la pagina */}
          <div className="p-6 bajo:py-3">{header}</div>
        </nav>
        {noticesPanel}
        </>
      );
    }

    // Variante banda: encabezado de los formularios con volver, titulo y acciones a la derecha
    if (variant === "banda") {
      return (
        <>
        <nav className={`w-full flex flex-wrap xl:flex-nowrap items-center justify-center sm:justify-between gap-3 px-4 sm:px-8 py-4 sm:py-6 bajo:sm:py-2 ${navigationBackground} ${className}`} style={style}>
          <div className="flex items-center gap-3 sm:gap-5">
            {onBack && backButton("w-7 h-7")}
            {Icon && (
              <span className="flex items-center justify-center w-10 h-10 rounded-m3-full bg-bg-w/10 border-2 border-bg-w/80 shrink-0">
                <Icon className="w-6 h-6 text-bg-w" />
              </span>
            )}
            {avatar && <img className="w-20 h-20 sm:w-32 sm:h-32 bajo:sm:w-20 bajo:sm:h-20" src={avatar} alt="" />}
            <h1 className="text-m3-headline-small text-bg-w font-bold">{title}</h1>
          </div>
          {links && <div className="order-last w-full xl:order-none xl:w-auto xl:mr-auto">{links}</div>}
          {actions}
        </nav>
        {callMap}
        </>
      );
    }

    return (
      <>
      <nav className="relative z-50 w-full bg-bg-s950 bg-linear-120 from-bg-s950 via-bg-s800 via-55% to-bg-t950 h-20 flex justify-center items-center shadow-m3-2">
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-6">
          <div className="flex w-full h-16 items-center justify-between gap-3 sm:gap-6">

            {/* Logo: lleva al inicio */}
            <Link to="/home" aria-label="Ir al inicio" className="shrink-0">
              <img className="w-24 h-24 sm:w-32 sm:h-32 lg:w-40 lg:h-40 object-contain" src={logo} alt="Flora" />
            </Link>

            {/* Buscador de modulos */}
            <div className="flex-1 min-w-0 max-w-200">
                 <SearchField
                    value={search}
                    onChange={setSearch}
                    onSubmit={handleSearch}
                    onClear={handleClear}
                    placeholder="¿A dónde vas? órdenes, nueva orden, categorías, inventario..."
                    size="md"
                    variant="white"
                    className="w-full"
                />
            </div>

            {/* campana: mesas llamando (quien ve ordenes) y avisos del inventario (quien ve inventario); el numerito dice cuantos hay */}
            {(can("inventario_listar") || can("ordenes_listar")) && (
                <div className="relative shrink-0">
                    <IconButton
                        variant="primary"
                        onClick={() => setNoticesOpen(true)}
                        ariaLabel={lowStock.length ? `Notificaciones: ${noticeSummary}` : "Notificaciones"}
                    >
                        <Bell/>
                    </IconButton>
                    {lowStock.length > 0 && (
                        <span aria-hidden="true" className="pointer-events-none absolute -top-1 -right-1 min-w-5 h-5 px-1 flex items-center justify-center rounded-m3-full bg-m3-error text-m3-on-error text-m3-label-small font-bold ring-2 ring-bg-s950">
                            {lowStock.length > 99 ? "99+" : lowStock.length}
                        </span>
                    )}
                </div>
            )}

            <IconButton
                variant="primary"
                onClick={toggleTheme}
                ariaLabel={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
                className="shrink-0"
            >
                {theme === "dark" ? <Sun/> : <Moon/>}
            </IconButton>

            {/* Menu de modulos, la seccion actual queda marcada */}
            <Dropdown className="relative shrink-0">
                <DropdownTrigger>
                    <IconButton variant="primary" ariaLabel="Menú de módulos">
                        <Menu/>
                    </IconButton>
                </DropdownTrigger>

                <DropdownContent className="absolute right-0 top-full mt-2 z-50 w-60 max-w-[calc(100vw-1.5rem)] bg-bg-s950 border-bd-t300/40 text-bg-w">
                  {allowedLinks.slice(1).map((link) => (
                    <DropdownItem key={link.to} to={link.to} active={(link.section ?? link.to) === currentSection}>
                      {link.label}
                    </DropdownItem>
                  ))}

                  <div className="my-1 border-t border-bg-w/15" />

                  <DropdownItem onClick={() => setProfileOpen(true)}>Mi perfil</DropdownItem>
                  <DropdownItem onClick={confirmLogout}>Cerrar sesión</DropdownItem>
                </DropdownContent>
            </Dropdown>

            </div>
          </div>
      </nav>
      {noticesPanel}

      <ProfileModal
        open={profileOpen}
        onClose={() => {
          setProfileOpen(false);
          // se limpia el aviso de abrir el perfil para que al recargar no salga otra vez
          if (location.state?.openProfile) navigate(pathname, { replace: true, state: null });
        }}
      />
      </>
    );


}

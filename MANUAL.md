# Manual de usuario de Flora

Lo que ves en Flora depende de tus permisos: si no tienes un permiso, el botón o la sección no aparece.
El **superusuario** puede todo; el **Administrador** tiene todos los permisos del grupo Administrador (el superusuario se los puede quitar).

---

## 1. Entrar y salir

- Entra con tu correo y contraseña. Con **el ojito** del campo puedes ver lo que escribes.
- Si te equivocas **3 veces**, la cuenta queda bloqueada **15 minutos**.
- **¿Olvidaste la contraseña?** Te llega un código de 6 números al correo (vence en 10 minutos) y con él pones una nueva.
- La contraseña debe tener **entre 10 y 64 caracteres**, con una mayúscula, una minúscula, un número y un caracter especial (ej: `Flora#2026cafe`).
- Si no usas Flora en **10 minutos**, sale un aviso con un minuto para seguir; si no respondes se cierra la sesión
  y en la pantalla de ingreso te dice por qué se cerró.

## 2. Inicio y barra superior

- La barra lleva a cada módulo y tiene un **buscador** (escribe "comanda", "cierre", "stock"... y te lleva).
- La barra de cada módulo tiene dos pisos: arriba los módulos, y abajo el título y los botones de esa página.
- **Campana**: avisos de productos con poco stock y de lotes que vencen en los próximos 7 días (o que ya vencieron).
  Cuando aparece uno nuevo también sale una alerta en la esquina, con sonido. Cada aviso suena distinto:
  *din-don* = una mesa llama o pide la cuenta; dos golpecitos graves = un producto se está acabando;
  tres pitidos cortos = un lote vencido o por vencer. El navegador solo deja sonar después de tocar la página una vez.
- **Sol / luna**: cambia entre modo claro y oscuro.
- **Mi perfil**: tus datos, tu foto y el **Tema** (Automático, Claro u Oscuro).
- **Ver ventas del día** (botón del inicio, para administración): ventas de hoy y de la semana, ticket promedio, órdenes abiertas,
  lo más vendido y las horas de más movimiento.
- **Avisos de las mesas**: cuando un cliente toca "Llamar al mesero" o "Pedir la cuenta" en la carta del QR, Flora se lo manda a
  **un mesero disponible** (con la app abierta, que no esté tomando un pedido ni atendiendo otra mesa). A ese mesero le **suena**
  y le queda el aviso fijo arriba a la derecha hasta que toque **Atender**. Si en 30 segundos no lo toma, pasa al siguiente mesero
  libre; si no hay nadie libre, les llega a todos. En la campana ves si estás *Disponible*, *Tomando un pedido* o *Atendiendo la mesa N*.

## 3. Órdenes (meseros)

1. **Agregar orden** o toca una mesa libre en **Más → Mesas** (el plano).
2. Busca los platillos, pon observaciones y guarda.
   No deja pedir más de lo que alcanza el inventario: la tarjeta del platillo dice **Quedan N** cuando quedan pocos y
   **Agotado** cuando ya no alcanza (cuenta también lo que ya está pedido en otras mesas y todavía no se ha cobrado).
   Si se intenta agregar de más sale un aviso de que ya no hay disponibilidad. En la carta del QR esos platillos salen como **Agotado**.
3. La orden sigue estos pasos desde su detalle (botón del ojo en la lista):
   **En cocina → Pedido listo → Entregado → Pidió la cuenta → Pagada**.
4. **Imprimir comanda** saca el ticket para cocina.
5. **Anular** cancela la orden (queda en el historial). Una orden pagada o anulada ya no se puede modificar.

### Cobrar

1. En el detalle de la orden dale **Registrar pago**.
2. **Propina**: sin propina, la sugerida del 10 % u otro valor.
3. **Descuento o cortesía** (solo si tienes el permiso): escribe el valor (o toca 10 %, 20 % o Cortesía total) y el **motivo**.
4. **¿Cómo paga?**: Efectivo, Nequi o Transferencia. En efectivo escribe con cuánto paga (o toca *Justo*, $20.000…) y sale la **devuelta**.
   Por Nequi o Transferencia sale el **QR** del medio de pago del negocio con el valor: toca **Mostrar al cliente** para verlo grande,
   o **Copiar número**. Toca **Tomar foto del comprobante** (en celular o tablet abre la cámara) y marca **Ya revisé que el dinero llegó**;
   sin la foto y sin esa marca no deja cobrar. La foto queda guardada en la orden (**Ver comprobante**) y no es pública.
5. **Cuenta dividida**: toca **Dividir cuenta** y cada parte tiene su forma de pago y su valor (por ejemplo, la mitad en efectivo y la mitad por Nequi).
   **Partes iguales** reparte el total, y **Otra parte** agrega más personas. Flora te avisa si falta o sobra plata por repartir.
6. **Cobrar**. La mesa queda libre y se descuentan del inventario los productos de la receta de cada plato.
   Si algún producto no alcanzaba, el aviso te dice cuál para que el encargado lo revise.
7. **Imprimir recibo** saca el ticket con el descuento, la propina, cada forma de pago, la devuelta y quién cobró.

## 4. Cocina

Cuando la cocina toca **Lista para entrega**, al mesero que tomó la orden le suena el aviso **Pedido de la mesa N listo**
(con su propio sonido). **Ver mesa** abre el mapa con la mesa marcada y **Entregar orden** lleva directo a la orden.

- En **Órdenes → Más → Cocina** se abre la ventana de la cocina con las comandas por preparar, la más vieja primero, con platillos y observaciones.
  También la encuentras escribiendo "cocina" en el buscador.
- La etiqueta dice cuánto lleva esperando: **verde** (a tiempo), **caramelo** desde 10 minutos y **roja** desde 20.
- Cuando el pedido esté listo dale **Lista para entrega**: pasa abajo a "Listas para llevar" y el mesero la ve en su lista y en el plano.
- La ventana se actualiza sola cada 10 segundos (puedes dejarla abierta en una tablet).

## 5. Cierre de caja (administración)

- En **Órdenes → Más → Cierre de caja** eliges el día y ves el total cobrado, lo que entró por cada forma de pago (con su porcentaje),
  las propinas, los descuentos y la lista de órdenes cobradas.
- **Arqueo**: cuenta el efectivo del cajón y escríbelo en **Contado en el cajón**. Flora dice si **cuadra**, **sobra** o **falta**.
  Si no cuadra, escribe en la observación qué pasó. **Guardar cierre** lo deja registrado con tu nombre y la hora (se puede cerrar por turnos).
- **Imprimir cierre** saca el resumen en ticket, con el último arqueo.

## 6. Menú

- **Agregar platillo**: nombre, precio, categoría, descripción, foto (toca o arrastra al cuadro) y **receta**.
- **Receta**: elige un producto del inventario, las unidades que gasta un plato y **Agregar**. Puedes cambiar las unidades o quitar productos.
  Si un plato no tiene receta, al cobrarlo no se descuenta nada.
- **Gestionar categorías** está dentro del formulario y en la lista del menú.
- Con el lápiz se abre la ventana de **actualizar plato** (igual a la de crear, con la foto actual) y se puede ocultar de la carta sin borrarlo.
- Las listas se ordenan con el selector **ID** (primero el más antiguo o el más reciente) o tocando el título de cualquier columna.

## 7. Inventario y proveedores

- Cada producto tiene lotes con cantidad y fecha de vencimiento; al cobrar se gasta primero el lote que vence antes.
- El **mínimo** de cada producto es el que dispara los avisos de poco stock.
- La cantidad de un lote se cambia directo con el lápiz.
- Los proveedores se asocian a los productos que venden. Todos los insumos de la carta vienen con su proveedor (migración 0049).
- Para que un platillo tenga límite al pedir necesita receta; si no tiene, se puede pedir sin límite.
- **Registrar compra** (en Proveedores o en el detalle de un proveedor): elige el proveedor, la factura y por cada producto
  la cantidad, el costo y la fecha de vencimiento. Cada uno entra al inventario como un **lote nuevo**. Abajo ves las compras anteriores.

## 8. Usuarios y permisos

- **Usuarios**: crear, editar, habilitar/inhabilitar. En el detalle de cada usuario está la sección **Accesos**:
  sus últimos ingresos y los intentos fallidos con fecha, equipo y motivo.
- **Permisos**: grupos (Administrador, Mesero...) y permisos individuales. Si le quitas un permiso a alguien lo pierde al momento.

## 9. Reportes

Cada módulo tiene su botón de **Reporte** (PDF o Excel) con filtros y rango de fechas.

## 10. Configuración

Solo administrador y superusuario: el plano de mesas (crear, mover, girar, zonas y capacidad).

**QR de las mesas**: imprime una hoja con un QR por mesa. El cliente lo escanea y ve la carta en su celular, y desde ahí puede
**llamar al mesero** o **pedir la cuenta** (el pedido se le sigue haciendo al mesero). Imprímelos cuando la app ya esté publicada en el servidor, así funcionan en cualquier celular.

Cuando una mesa llama, al mesero que le toca le sale el aviso con **Atender**: se abre el mapa con la mesa titilando
("Ve a la mesa N") y al llegar toca **Ya llegué: tomar pedido**, **Ver orden** o **Cobrar** (si pidió la cuenta). **Atendido** lo cierra.

**Medios de pago**: a donde llega la plata. Arriba hay dos botones: **Nequi** (solo el celular) y **Transferencia / Bre-B**
(la llave con su entidad, por ejemplo Daviplata, o la cuenta con su banco, que se eligen de una lista). Para que el cliente pague escaneando, genera el QR en la app de Nequi
o del banco (zona Bre-B) y sube la foto; si no la subes, Flora arma un QR con los datos para copiarlos.

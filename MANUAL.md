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
- **Campana**: avisos de productos con poco stock. Cuando un producto baja del mínimo también sale una alerta en la esquina.
- **Sol / luna**: cambia entre modo claro y oscuro.
- **Mi perfil**: tus datos, tu foto y el **Tema** (Automático, Claro u Oscuro).

## 3. Órdenes (meseros)

1. **Agregar orden** o toca una mesa libre en **Mesas** (el plano).
2. Busca los platillos (puedes escribir `2 capuchino` y Enter para agregar dos), pon observaciones y guarda.
3. La orden sigue estos pasos desde su detalle (botón del ojo en la lista):
   **En cocina → Pedido listo → Entregado → Pidió la cuenta → Pagada**.
4. **Imprimir comanda** saca el ticket para cocina.
5. **Anular** cancela la orden (queda en el historial). Una orden pagada o anulada ya no se puede modificar.

### Cobrar

1. En el detalle de la orden dale **Registrar pago**.
2. Elige cómo pagó el cliente: **Efectivo**, **Nequi / Daviplata** o **Transferencia**.
3. En efectivo escribe con cuánto paga (o toca *Justo*, $20.000, $50.000...) y Flora te dice la **devuelta**.
4. **Cobrar**. La mesa queda libre y se descuentan del inventario los productos de la receta de cada plato.
   Si algún producto no alcanzaba, el aviso te dice cuál para que el encargado lo revise.
5. **Imprimir recibo** saca el ticket con la forma de pago, lo recibido, la devuelta y quién cobró.

## 4. Cocina

- **Cocina** en la barra muestra las comandas por preparar, la más vieja primero, con platillos y observaciones.
- La etiqueta dice hace cuánto llegó: **gris** (a tiempo), **caramelo** desde 10 minutos y **roja** desde 20.
- Cuando el pedido esté listo dale **Lista para entrega**: sale de la pantalla y el mesero lo ve listo en su lista y en el plano.
- La pantalla se actualiza sola cada 10 segundos (puedes dejarla abierta en una tablet).

## 5. Cierre de caja (administración)

- En **Órdenes → Cierre de caja** eliges el día y ves: total cobrado, total por cada forma de pago,
  el **efectivo que debe haber en el cajón** (lo recibido menos las devueltas) y la lista de órdenes cobradas.
- **Imprimir cierre** saca el resumen en ticket.

## 6. Menú

- **Agregar platillo**: nombre, precio, categoría, descripción, foto (toca o arrastra al cuadro) y **receta**.
- **Receta**: elige un producto del inventario, las unidades que gasta un plato y **Agregar**. Puedes cambiar las unidades o quitar productos.
  Si un plato no tiene receta, al cobrarlo no se descuenta nada.
- **Gestionar categorías** está dentro del formulario y en la lista del menú.
- Con el lápiz se actualiza el plato y se puede ocultar de la carta sin borrarlo.

## 7. Inventario y proveedores

- Cada producto tiene lotes con cantidad y fecha de vencimiento; al cobrar se gasta primero el lote que vence antes.
- El **mínimo** de cada producto es el que dispara los avisos de poco stock.
- La cantidad de un lote se cambia directo con el lápiz.
- Los proveedores se asocian a los productos que venden.

## 8. Usuarios y permisos

- **Usuarios**: crear, editar, habilitar/inhabilitar. En el detalle de cada usuario está la sección **Accesos**:
  sus últimos ingresos y los intentos fallidos con fecha, equipo y motivo.
- **Permisos**: grupos (Administrador, Mesero...) y permisos individuales. Si le quitas un permiso a alguien lo pierde al momento.

## 9. Reportes

Cada módulo tiene su botón de **Reporte** (PDF o Excel) con filtros y rango de fechas.

## 10. Configuración

Solo administrador y superusuario: el plano de mesas (crear, mover, girar, zonas y capacidad).

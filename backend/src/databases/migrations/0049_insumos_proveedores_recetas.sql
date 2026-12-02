-- databases/migrations/0049_insumos_proveedores_recetas.sql
-- llena el inventario con los insumos que usan los platillos que ya estan creados,
-- les pone un lote con existencias, los conecta con un proveedor y arma las recetas
-- asi el sistema ya sabe cuanto alcanza para cada platillo y no deja pedir de mas
-- no toca ordenes ni recetas que ya existan
-- (se puede volver a correr sin problema)

BEGIN;

-- marca para los insumos que no tienen una marca propia
INSERT INTO marca (nombre)
SELECT 'Flora Insumos'
WHERE NOT EXISTS (SELECT 1 FROM marca WHERE lower(nombre) = 'flora insumos');

-- proveedores: solo se crea uno por categoria si esa categoria no tiene ninguno
CREATE TEMP TABLE tmp_proveedor (
    categoria TEXT, documento TEXT, nombre TEXT, telefono TEXT, correo TEXT, direccion TEXT
) ON COMMIT DROP;

INSERT INTO tmp_proveedor VALUES
    ('Insumos de café', '901456781', 'Café Origen Andino S.A.S.', '3104567812', 'ventas@origenandino.co', 'Calle 12 # 4-35'),
    ('Lácteos', '901234561', 'Lácteos La Pradera S.A.S.', '3112345610', 'pedidos@lapradera.co', 'Carrera 8 # 20-14'),
    ('Panadería y repostería', '901345672', 'Molinos y Harinas del Centro S.A.S.', '3123456721', 'comercial@molinoscentro.co', 'Avenida 5 # 33-10'),
    ('Carnes', '901567893', 'Carnes y Embutidos El Roble S.A.S.', '3135678932', 'ventas@elroble.co', 'Calle 45 # 12-08'),
    ('Frutas y verduras', '901678904', 'Frutas y Verduras La Cosecha', '3146789043', 'pedidos@lacosecha.co', 'Plaza de mercado, local 21'),
    ('Especias y condimentos', '901890126', 'Sazones y Salsas del Valle S.A.S.', '3168901265', 'ventas@sazonesvalle.co', 'Carrera 15 # 9-50'),
    ('Bebidas', '901789015', 'Distribuidora Bebidas Tropicales S.A.S.', '3157890154', 'ventas@bebidastropicales.co', 'Calle 60 # 3-22');

INSERT INTO proveedor (tipo_documento, numero_documento, nombre, numero_contacto, correo_empresa, direccion, categoria, observaciones)
SELECT 'NIT', t.documento, t.nombre, t.telefono, t.correo, t.direccion, t.categoria, 'Proveedor de insumos para la carta'
FROM tmp_proveedor t
WHERE NOT EXISTS (SELECT 1 FROM proveedor p WHERE p.categoria = t.categoria)
  AND NOT EXISTS (SELECT 1 FROM proveedor p WHERE p.numero_documento = t.documento);

-- insumos: nombre, categoria del proveedor, existencias del lote, minimo, valor, dias para vencer, ubicacion
CREATE TEMP TABLE tmp_insumo (
    nombre TEXT, categoria TEXT, existencias INT, minimo INT, valor INT, dias INT, ubicacion TEXT, descripcion TEXT
) ON COMMIT DROP;

INSERT INTO tmp_insumo VALUES
    ('Café molido', 'Insumos de café', 30, 8, 2500, 180, 'Bodega', 'Porción de café molido para una bebida'),
    ('Chocolate en polvo', 'Insumos de café', 25, 6, 1200, 180, 'Bodega', 'Porción de chocolate en polvo'),
    ('Miel de abejas', 'Insumos de café', 20, 5, 1500, 240, 'Bodega', 'Porción de miel para endulzar'),
    ('Leche entera', 'Lácteos', 40, 10, 900, 20, 'Nevera', 'Porción de leche entera'),
    ('Crema de leche', 'Lácteos', 15, 5, 1100, 20, 'Nevera', 'Porción de crema de leche'),
    ('Queso mozzarella', 'Lácteos', 30, 8, 2800, 30, 'Nevera', 'Porción de queso mozzarella rallado'),
    ('Queso parmesano', 'Lácteos', 15, 4, 3200, 45, 'Nevera', 'Porción de queso parmesano'),
    ('Queso cheddar', 'Lácteos', 15, 4, 2600, 30, 'Nevera', 'Porción de queso cheddar'),
    ('Queso azul', 'Lácteos', 10, 3, 3800, 30, 'Nevera', 'Porción de queso azul'),
    ('Mantequilla', 'Lácteos', 25, 6, 1300, 60, 'Nevera', 'Porción de mantequilla'),
    ('Helado de vainilla', 'Lácteos', 30, 8, 2200, 90, 'Congelador', 'Bola de helado de vainilla'),
    ('Helado de chocolate', 'Lácteos', 25, 6, 2200, 90, 'Congelador', 'Bola de helado de chocolate'),
    ('Helado de fresa', 'Lácteos', 25, 6, 2200, 90, 'Congelador', 'Bola de helado de fresa'),
    ('Masa para pizza', 'Panadería y repostería', 20, 6, 3500, 15, 'Nevera', 'Base de masa para una pizza'),
    ('Harina de trigo', 'Panadería y repostería', 40, 10, 600, 180, 'Bodega', 'Porción de harina de trigo'),
    ('Azúcar', 'Panadería y repostería', 50, 10, 300, 365, 'Bodega', 'Porción de azúcar'),
    ('Huevos', 'Panadería y repostería', 60, 12, 600, 25, 'Nevera', 'Huevo'),
    ('Chips de chocolate', 'Panadería y repostería', 25, 6, 1400, 180, 'Bodega', 'Porción de chips de chocolate'),
    ('Avena en hojuelas', 'Panadería y repostería', 25, 6, 700, 180, 'Bodega', 'Porción de avena en hojuelas'),
    ('Pepperoni', 'Carnes', 20, 5, 4200, 30, 'Nevera', 'Porción de pepperoni en rodajas'),
    ('Jamón', 'Carnes', 20, 5, 3600, 20, 'Nevera', 'Porción de jamón'),
    ('Tomate', 'Frutas y verduras', 25, 6, 700, 10, 'Nevera', 'Porción de tomate en rodajas'),
    ('Albahaca', 'Frutas y verduras', 15, 4, 500, 12, 'Nevera', 'Porción de albahaca fresca'),
    ('Piña', 'Frutas y verduras', 15, 4, 1500, 10, 'Nevera', 'Porción de piña en cubos'),
    ('Champiñones', 'Frutas y verduras', 15, 4, 1800, 12, 'Nevera', 'Porción de champiñones'),
    ('Pimentón', 'Frutas y verduras', 15, 4, 800, 10, 'Nevera', 'Porción de pimentón'),
    ('Cebolla', 'Frutas y verduras', 20, 5, 500, 20, 'Bodega', 'Porción de cebolla'),
    ('Aceitunas', 'Frutas y verduras', 15, 4, 1600, 120, 'Bodega', 'Porción de aceitunas'),
    ('Limón', 'Frutas y verduras', 40, 10, 400, 15, 'Nevera', 'Limón'),
    ('Fresas', 'Frutas y verduras', 20, 5, 1200, 12, 'Nevera', 'Porción de fresas'),
    ('Salsa de tomate', 'Especias y condimentos', 30, 8, 1000, 90, 'Bodega', 'Porción de salsa de tomate para pizza'),
    ('Orégano', 'Especias y condimentos', 30, 6, 200, 365, 'Bodega', 'Porción de orégano'),
    ('Leche de coco', 'Bebidas', 15, 4, 2500, 120, 'Bodega', 'Porción de leche de coco');

-- recetas por nombre del platillo (sin tildes y en minuscula para comparar)
CREATE TEMP TABLE tmp_receta (platillo TEXT, insumo TEXT, cantidad INT) ON COMMIT DROP;

INSERT INTO tmp_receta VALUES
    ('pizza margarita', 'Masa para pizza', 1), ('pizza margarita', 'Salsa de tomate', 1), ('pizza margarita', 'Queso mozzarella', 1),
    ('pizza margarita', 'Tomate', 1), ('pizza margarita', 'Albahaca', 1),
    ('pizza pepperoni', 'Masa para pizza', 1), ('pizza pepperoni', 'Salsa de tomate', 1), ('pizza pepperoni', 'Queso mozzarella', 1),
    ('pizza pepperoni', 'Pepperoni', 1),
    ('pizza hawaiana', 'Masa para pizza', 1), ('pizza hawaiana', 'Salsa de tomate', 1), ('pizza hawaiana', 'Queso mozzarella', 1),
    ('pizza hawaiana', 'Jamón', 1), ('pizza hawaiana', 'Piña', 1),
    ('pizza vegetariana', 'Masa para pizza', 1), ('pizza vegetariana', 'Salsa de tomate', 1), ('pizza vegetariana', 'Queso mozzarella', 1),
    ('pizza vegetariana', 'Champiñones', 1), ('pizza vegetariana', 'Pimentón', 1), ('pizza vegetariana', 'Cebolla', 1),
    ('pizza vegetariana', 'Aceitunas', 1),
    ('pizza cuatro quesos', 'Masa para pizza', 1), ('pizza cuatro quesos', 'Salsa de tomate', 1), ('pizza cuatro quesos', 'Queso mozzarella', 1),
    ('pizza cuatro quesos', 'Queso parmesano', 1), ('pizza cuatro quesos', 'Queso cheddar', 1), ('pizza cuatro quesos', 'Queso azul', 1),
    ('malteada de vainilla', 'Helado de vainilla', 2), ('malteada de vainilla', 'Leche entera', 1),
    ('malteada de chocolate', 'Helado de chocolate', 2), ('malteada de chocolate', 'Leche entera', 1),
    ('malteada de chocolate', 'Chocolate en polvo', 1),
    ('malteada de fresa', 'Helado de fresa', 2), ('malteada de fresa', 'Leche entera', 1), ('malteada de fresa', 'Fresas', 1),
    ('malteada de cafe', 'Helado de vainilla', 2), ('malteada de cafe', 'Leche entera', 1), ('malteada de cafe', 'Café molido', 1),
    ('capuchino', 'Café molido', 1), ('capuchino', 'Leche entera', 2),
    ('latte', 'Café molido', 1), ('latte', 'Leche entera', 2),
    ('macchiato', 'Café molido', 1), ('macchiato', 'Leche entera', 1),
    ('cafe con miel', 'Café molido', 1), ('cafe con miel', 'Miel de abejas', 1),
    ('cafe de olla', 'Café molido', 1), ('cafe de olla', 'Azúcar', 1),
    ('galletas de mantequilla', 'Harina de trigo', 1), ('galletas de mantequilla', 'Mantequilla', 1),
    ('galletas de mantequilla', 'Azúcar', 1), ('galletas de mantequilla', 'Huevos', 1),
    ('galletas de limon', 'Harina de trigo', 1), ('galletas de limon', 'Mantequilla', 1),
    ('galletas de limon', 'Azúcar', 1), ('galletas de limon', 'Limón', 1),
    ('galletas de avena', 'Avena en hojuelas', 1), ('galletas de avena', 'Harina de trigo', 1),
    ('galletas de avena', 'Mantequilla', 1), ('galletas de avena', 'Azúcar', 1),
    ('galletas con chips de chocolate', 'Harina de trigo', 1), ('galletas con chips de chocolate', 'Mantequilla', 1),
    ('galletas con chips de chocolate', 'Azúcar', 1), ('galletas con chips de chocolate', 'Chips de chocolate', 1),
    ('limonada de coco', 'Limón', 2), ('limonada de coco', 'Leche de coco', 1), ('limonada de coco', 'Azúcar', 1);

-- receta de respaldo por categoria para platillos que no salen arriba (pizza, cafe, malteada...)
CREATE TEMP TABLE tmp_receta_categoria (patron TEXT, insumo TEXT, cantidad INT) ON COMMIT DROP;

INSERT INTO tmp_receta_categoria VALUES
    ('pizza', 'Masa para pizza', 1), ('pizza', 'Salsa de tomate', 1), ('pizza', 'Queso mozzarella', 1),
    ('malteada', 'Helado de vainilla', 2), ('malteada', 'Leche entera', 1),
    ('cafe', 'Café molido', 1), ('cafe', 'Leche entera', 1),
    ('galleta', 'Harina de trigo', 1), ('galleta', 'Mantequilla', 1), ('galleta', 'Azúcar', 1),
    ('jugo', 'Azúcar', 1), ('limonada', 'Limón', 2), ('limonada', 'Azúcar', 1);

DO $$
DECLARE
    v_marca INT;
    v_cuentadante INT;
    v_siguiente INT;
    v_codigo INT := 1;
    v_id TEXT;
    v_proveedor INT;
    ins RECORD;
BEGIN
    SELECT id INTO v_marca FROM marca WHERE lower(nombre) = 'flora insumos' LIMIT 1;
    -- el responsable de los insumos es el primer usuario (el administrador)
    SELECT id INTO v_cuentadante FROM usuario ORDER BY id LIMIT 1;
    IF v_cuentadante IS NULL THEN
        RAISE NOTICE 'No hay usuarios, no se cargan insumos';
        RETURN;
    END IF;

    -- el siguiente numero libre para ids tipo P001
    SELECT COALESCE(MAX(substring(id FROM 2)::INT), 0) + 1 INTO v_siguiente
    FROM producto WHERE id ~ '^P[0-9]+$';

    FOR ins IN SELECT * FROM tmp_insumo LOOP
        -- si ya hay un producto con ese nombre se usa ese mismo
        SELECT id INTO v_id FROM producto
        WHERE lower(translate(nombre, 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = lower(translate(ins.nombre, 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU'))
        LIMIT 1;

        IF v_id IS NULL THEN
            -- busca un id y un codigo de barras que no esten usados
            WHILE EXISTS (SELECT 1 FROM producto WHERE id = 'P' || lpad(v_siguiente::TEXT, 3, '0')) LOOP
                v_siguiente := v_siguiente + 1;
            END LOOP;
            WHILE EXISTS (SELECT 1 FROM producto WHERE codigo_barras = '77099' || lpad(v_codigo::TEXT, 8, '0')) LOOP
                v_codigo := v_codigo + 1;
            END LOOP;
            v_id := 'P' || lpad(v_siguiente::TEXT, 3, '0');

            INSERT INTO producto (id, marca_id, cuentadante_id, codigo_barras, nombre, cantidad_minima, valor_unitario, descripcion, ubicacion)
            VALUES (v_id, v_marca, v_cuentadante, '77099' || lpad(v_codigo::TEXT, 8, '0'), ins.nombre, ins.minimo, ins.valor, ins.descripcion, ins.ubicacion);
            v_siguiente := v_siguiente + 1;
            v_codigo := v_codigo + 1;
        END IF;

        -- lote nuevo solo si no le queda nada disponible y vigente
        -- (a los productos que ya tenian existencias no se les toca la cantidad)
        IF NOT EXISTS (
            SELECT 1 FROM lote
            WHERE producto_id = v_id AND estado = 'Disponible' AND cantidad > 0 AND fecha_vencimiento >= CURRENT_DATE
        ) THEN
            INSERT INTO lote (producto_id, numero_lote, cantidad, fecha_vencimiento, estado)
            SELECT v_id, COALESCE(MAX(numero_lote), 0) + 1, ins.existencias, CURRENT_DATE + ins.dias, 'Disponible'
            FROM lote WHERE producto_id = v_id;
        END IF;

        -- se conecta con el proveedor de su categoria si todavia no tiene uno
        IF NOT EXISTS (SELECT 1 FROM proveedor_producto WHERE producto_id = v_id) THEN
            SELECT id INTO v_proveedor FROM proveedor WHERE categoria = ins.categoria ORDER BY estado DESC, id LIMIT 1;
            IF v_proveedor IS NOT NULL THEN
                INSERT INTO proveedor_producto (proveedor_id, producto_id) VALUES (v_proveedor, v_id)
                ON CONFLICT DO NOTHING;
            END IF;
        END IF;

        v_id := NULL;
        v_proveedor := NULL;
    END LOOP;

    -- los productos que quedaron sin proveedor (creados a mano) van con el primero activo
    INSERT INTO proveedor_producto (proveedor_id, producto_id)
    SELECT (SELECT id FROM proveedor ORDER BY estado DESC, id LIMIT 1), p.id
    FROM producto p
    WHERE NOT EXISTS (SELECT 1 FROM proveedor_producto pp WHERE pp.producto_id = p.id)
      AND EXISTS (SELECT 1 FROM proveedor)
    ON CONFLICT DO NOTHING;
END $$;

-- recetas por nombre, solo para platillos que todavia no tienen receta
INSERT INTO platillo_receta (platillo_id, producto_id, cantidad)
SELECT pl.id, pr.id, r.cantidad
FROM platillo pl
JOIN tmp_receta r ON r.platillo = lower(translate(trim(pl.nombre), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU'))
JOIN producto pr ON lower(translate(pr.nombre, 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = lower(translate(r.insumo, 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU'))
WHERE NOT EXISTS (SELECT 1 FROM platillo_receta x WHERE x.platillo_id = pl.id)
ON CONFLICT DO NOTHING;

-- a los que siguen sin receta se les pone la de su tipo (por nombre o por categoria)
INSERT INTO platillo_receta (platillo_id, producto_id, cantidad)
SELECT pl.id, pr.id, rc.cantidad
FROM platillo pl
LEFT JOIN categoria c ON c.id = pl.categoria_id
JOIN LATERAL (
    -- se queda con el primer patron que coincida para no mezclar recetas
    SELECT t.patron
    FROM (SELECT DISTINCT patron FROM tmp_receta_categoria) t
    WHERE lower(translate(pl.nombre || ' ' || COALESCE(c.nombre, ''), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) LIKE '%' || t.patron || '%'
    ORDER BY position(t.patron IN lower(translate(pl.nombre || ' ' || COALESCE(c.nombre, ''), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')))
    LIMIT 1
) elegido ON TRUE
JOIN tmp_receta_categoria rc ON rc.patron = elegido.patron
JOIN producto pr ON lower(translate(pr.nombre, 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = lower(translate(rc.insumo, 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU'))
WHERE NOT EXISTS (SELECT 1 FROM platillo_receta x WHERE x.platillo_id = pl.id)
ON CONFLICT DO NOTHING;

COMMIT;

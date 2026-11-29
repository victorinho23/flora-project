-- databases/migrations/0046_insert_platillos_carta.sql
-- los platillos de la carta que antes salian fijos en las cards del inicio (cafes, pizzas, malteadas y galletas)
-- ahora quedan en la base para que el inicio y la carta del QR los muestren desde ahi
-- solo agrega los que falten: si ya tienes un platillo con ese nombre (en cualquier categoria) no se toca
-- las fotos estan en backend/uploads/menu/carta-*.webp
-- (se puede volver a correr sin problema)

-- la categoria de galletas no venia en las de antes
INSERT INTO categoria (nombre) VALUES ('Galletas') ON CONFLICT (nombre) DO NOTHING;

INSERT INTO platillo (categoria_id, nombre, precio, descripcion, imagen)
SELECT c.id, d.nombre, d.precio, d.descripcion, d.imagen
FROM (VALUES
    -- cafes
    ('Cafés', 'Café con miel', 12000, 'Un café más saludable: reemplazamos el azúcar por miel.', '/uploads/menu/carta-cafe-con-miel.webp'),
    ('Cafés', 'Capuchino', 18000, 'Espuma cremosa con toque de cacao y aroma intenso.', '/uploads/menu/carta-capuchino.webp'),
    ('Cafés', 'Latte', 20000, 'Suave mezcla de café y leche con arte en la espuma.', '/uploads/menu/carta-latte.webp'),
    ('Cafés', 'Macchiato', 18000, 'Espresso marcado con una nube ligera de leche.', '/uploads/menu/carta-macchiato.webp'),
    -- pizzas
    ('Pizzas', 'Pizza margarita', 25000, 'Clásica con tomate, mozzarella y albahaca fresca.', '/uploads/menu/carta-pizza-margarita.webp'),
    ('Pizzas', 'Pizza pepperoni', 28000, 'Queso fundido y rodajas de pepperoni.', '/uploads/menu/carta-pizza-pepperoni.webp'),
    ('Pizzas', 'Pizza cuatro quesos', 30000, 'Mezcla cremosa de mozzarella, gorgonzola, parmesano y provolone.', '/uploads/menu/carta-pizza-cuatro-quesos.webp'),
    ('Pizzas', 'Pizza vegetariana', 27000, 'Verduras frescas, aceitunas y orégano.', '/uploads/menu/carta-pizza-vegetariana.webp'),
    -- malteadas
    ('Malteadas', 'Malteada de chocolate', 18000, 'Cremosa, con cacao intenso y helado.', '/uploads/menu/carta-malteada-chocolate.webp'),
    ('Malteadas', 'Malteada de fresa', 18000, 'Dulce y refrescante, con trozos de fruta.', '/uploads/menu/carta-malteada-fresa.webp'),
    ('Malteadas', 'Malteada de vainilla', 18000, 'Suave y clásica, con aroma natural.', '/uploads/menu/carta-malteada-vainilla.webp'),
    ('Malteadas', 'Malteada de café', 19000, 'Mezcla de espresso y helado cremoso.', '/uploads/menu/carta-malteada-cafe.webp'),
    -- galletas
    ('Galletas', 'Galletas con chips de chocolate', 6000, 'Crujientes y dulces, con trozos de chocolate.', '/uploads/menu/carta-galletas-chips-chocolate.webp'),
    ('Galletas', 'Galletas de avena', 5000, 'Saludables y suaves, con toque de miel.', '/uploads/menu/carta-galletas-avena.webp'),
    ('Galletas', 'Galletas de mantequilla', 5000, 'Doradas y delicadas, con sabor clásico.', '/uploads/menu/carta-galletas-mantequilla.webp'),
    ('Galletas', 'Galletas de limón', 8000, 'Ligeras y frescas, con aroma cítrico.', '/uploads/menu/carta-galletas-limon.webp')
) AS d(categoria, nombre, precio, descripcion, imagen)
INNER JOIN categoria c ON c.nombre = d.categoria
-- si ya existe con ese nombre (sin importar mayusculas) se deja como esta
WHERE NOT EXISTS (SELECT 1 FROM platillo p WHERE LOWER(p.nombre) = LOWER(d.nombre));

-- a los platillos que ya tenias con el mismo nombre pero sin foto se les pone la de la carta
UPDATE platillo p
SET imagen = d.imagen
FROM (VALUES
    ('Café con miel', '/uploads/menu/carta-cafe-con-miel.webp'),
    ('Capuchino', '/uploads/menu/carta-capuchino.webp'),
    ('Latte', '/uploads/menu/carta-latte.webp'),
    ('Macchiato', '/uploads/menu/carta-macchiato.webp'),
    ('Pizza margarita', '/uploads/menu/carta-pizza-margarita.webp'),
    ('Pizza pepperoni', '/uploads/menu/carta-pizza-pepperoni.webp'),
    ('Pizza cuatro quesos', '/uploads/menu/carta-pizza-cuatro-quesos.webp'),
    ('Pizza vegetariana', '/uploads/menu/carta-pizza-vegetariana.webp'),
    ('Malteada de chocolate', '/uploads/menu/carta-malteada-chocolate.webp'),
    ('Malteada de fresa', '/uploads/menu/carta-malteada-fresa.webp'),
    ('Malteada de vainilla', '/uploads/menu/carta-malteada-vainilla.webp'),
    ('Malteada de café', '/uploads/menu/carta-malteada-cafe.webp'),
    ('Galletas con chips de chocolate', '/uploads/menu/carta-galletas-chips-chocolate.webp'),
    ('Galletas de avena', '/uploads/menu/carta-galletas-avena.webp'),
    ('Galletas de mantequilla', '/uploads/menu/carta-galletas-mantequilla.webp'),
    ('Galletas de limón', '/uploads/menu/carta-galletas-limon.webp')
) AS d(nombre, imagen)
WHERE LOWER(p.nombre) = LOWER(d.nombre) AND (p.imagen IS NULL OR p.imagen = '');

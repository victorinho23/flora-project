# Subir Flora a un servidor gratis y con HTTPS

Esta guía deja Flora en internet con una dirección tipo **https://flora-cafe.duckdns.org**, con candado (HTTPS) y sin pagar nada.

| Pieza | Para qué | Costo |
| --- | --- | --- |
| **Oracle Cloud "Always Free"** | un servidor Linux (VM) que no se vence | gratis |
| **DuckDNS** | el nombre `algo.duckdns.org` que apunta al servidor | gratis |
| **Caddy** | sirve el frontend, pasa `/api` al backend y saca el certificado HTTPS solo (Let's Encrypt) | gratis |
| PostgreSQL, Node.js | la base y el backend, en el mismo servidor | gratis |

Todo queda en una sola máquina: la base, el backend, las fotos de `uploads/` y el frontend ya compilado.

> **¿Por qué no Render, Vercel o Netlify?** Sirven para el frontend, pero el backend de Flora guarda las fotos en disco
> y en los planes gratis de esos servicios el disco se borra cada vez que el servicio se reinicia o se duerme.
> Además, la base gratis de Render se borra a los 30 días. Para Flora es mejor una VM propia.

> **Ojo con la tarjeta:** Oracle pide una tarjeta débito o crédito al registrarse solo para verificar que eres una persona.
> Mientras uses solo recursos marcados como **Always Free** no te cobran. No le des "Upgrade to Pay As You Go".

---

## 0. Lo que necesitas antes

- El proyecto en GitHub (rama `dev` o `main`).
- Una terminal en tu Ubuntu (ya tienes `ssh`).
- Una cuenta de Gmail para mandar los correos de recuperar contraseña (opcional).

---

## 1. Crear el servidor en Oracle Cloud

1. Entra a <https://www.oracle.com/cloud/free/> y crea la cuenta. Elige una **región de inicio** cercana
   (por ejemplo *Bogotá* o *São Paulo*). La región no se puede cambiar después.
2. En el menú: **Compute → Instances → Create instance**.
3. **Name:** `flora`.
4. **Image:** cambia a **Canonical Ubuntu 24.04**.
5. **Shape:** *Change shape → Ampere → VM.Standard.A1.Flex*, con **1 OCPU y 6 GB de RAM** (sobra para Flora y queda dentro de lo gratis).
   - Si sale *"Out of capacity"*, prueba más tarde o usa **VM.Standard.E2.1.Micro** (AMD, 1 GB de RAM). También sirve; en el paso 3 se le pone memoria swap.
6. **SSH keys:** elige *Generate a key pair for me* y **descarga la llave privada** (`ssh-key-XXXX.key`). Sin ella no podrás entrar.
7. **Create**. Cuando quede en verde (*Running*), copia la **Public IP address**.

### 1.1 Abrir los puertos 80 y 443 en Oracle

Oracle bloquea todo menos SSH por defecto.

1. En la instancia, entra a la **Subnet** (en *Primary VNIC*) → **Security Lists** → la *Default Security List*.
2. **Add Ingress Rules** y agrega dos reglas:
   - Source CIDR `0.0.0.0/0`, protocolo TCP, puerto destino **80**
   - Source CIDR `0.0.0.0/0`, protocolo TCP, puerto destino **443**

---

## 2. Sacar el nombre gratis en DuckDNS

1. Entra a <https://www.duckdns.org> e inicia sesión con Google o GitHub.
2. Escribe el nombre que quieras (ej: `flora-cafe`) y dale **add domain**.
3. En el campo **current ip** pon la **IP pública** de Oracle y dale **update ip**.

Desde ahora `flora-cafe.duckdns.org` apunta a tu servidor. En el resto de la guía cambia `flora-cafe` por el tuyo.

---

## 3. Entrar al servidor y preparar todo

En tu computador:

```bash
chmod 600 ~/Descargas/ssh-key-XXXX.key
ssh -i ~/Descargas/ssh-key-XXXX.key ubuntu@IP_PUBLICA
```

Ya adentro del servidor:

```bash
# actualizar el sistema
sudo apt update && sudo apt upgrade -y

# las imagenes de Ubuntu de Oracle traen un firewall (iptables) que bloquea 80 y 443: se abren
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo apt install -y iptables-persistent   # dile que SI guarde las reglas
sudo netfilter-persistent save

# solo si elegiste la maquina pequeña de 1 GB (E2.1.Micro): 2 GB de swap para que no se quede sin memoria
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 3.1 Node.js 22, Git y PostgreSQL

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git postgresql
node -v   # debe decir v22.x
```

### 3.2 Caddy (el que pone el HTTPS)

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

---

## 4. Crear la base de datos

Inventa una contraseña larga para la base (no la de tu correo) y úsala aquí y en el `.env`:

```bash
sudo -u postgres psql -c "CREATE USER flora WITH PASSWORD 'CAMBIA_ESTA_CLAVE_LARGA';"
sudo -u postgres psql -c "CREATE DATABASE flora OWNER flora;"
```

PostgreSQL solo escucha dentro del servidor (no se abre a internet), así está bien.

---

## 5. Bajar el proyecto y correr las migraciones

```bash
cd ~
git clone https://github.com/victorinho23/flora-project.git
cd flora-project
git checkout dev   # o la rama que quieras publicar

# todas las migraciones en orden (0001 ... 0043); se detiene si alguna falla
for f in backend/src/databases/migrations/*.sql; do
  echo ">> $f"
  PGPASSWORD='CAMBIA_ESTA_CLAVE_LARGA' psql -h localhost -U flora -d flora -v ON_ERROR_STOP=1 -f "$f" || break
done
```

La migración `0023_insert_usuario_admin.sql` crea el administrador inicial. **Cámbiale la contraseña apenas entres.**

---

## 6. Configurar y arrancar el backend

```bash
cd ~/flora-project/backend
npm ci --omit=dev
nano .env
```

Pega esto y cambia los valores (en `nano`: `Ctrl+O` guarda, `Ctrl+X` sale):

```ini
PORT=4000
DB_HOST=localhost
DB_PORT=5432
DB_USER=flora
DB_PASSWORD=CAMBIA_ESTA_CLAVE_LARGA
DB_NAME=flora

# frase larga y secreta para firmar las sesiones (puedes sacar una con: openssl rand -hex 32)
JWT_SECRET=PEGA_AQUI_UNA_FRASE_LARGA
JWT_EXPIRES=8h

# la direccion publica (con https y sin / al final)
FRONTEND_URL=https://flora-cafe.duckdns.org
PUBLIC_URL=https://flora-cafe.duckdns.org

# el backend queda detras de Caddy: asi el limite de intentos y el registro de accesos ven la IP real
TRUST_PROXY=1

# correo para el codigo de recuperar contraseña (opcional)
# en Gmail: activa la verificacion en 2 pasos y crea una "contraseña de aplicacion"
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=tu_correo@gmail.com
SMTP_PASS=la_contraseña_de_aplicacion
MAIL_FROM=Flora <tu_correo@gmail.com>
```

```bash
chmod 600 .env     # que solo tu usuario pueda leerlo
npm test           # deben pasar todas las pruebas
```

### 6.1 Dejarlo corriendo siempre (systemd)

Así el backend arranca solo si el servidor se reinicia y se levanta otra vez si se cae:

```bash
sudo tee /etc/systemd/system/flora-backend.service > /dev/null <<'EOF'
[Unit]
Description=Backend de Flora
After=network.target postgresql.service

[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/flora-project/backend
ExecStart=/usr/bin/node src/server.js
Restart=always
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now flora-backend
sudo systemctl status flora-backend   # debe decir "active (running)"
```

Para ver los mensajes del backend: `journalctl -u flora-backend -f`.

---

## 7. Compilar el frontend

El frontend llama al backend por la misma dirección, en `/api`:

```bash
cd ~/flora-project/frontend
echo "VITE_API_URL=https://flora-cafe.duckdns.org/api" > .env.production
npm ci
npm run build
```

Queda la carpeta `frontend/dist`. Caddy necesita poder leerla:

```bash
chmod o+x /home/ubuntu /home/ubuntu/flora-project /home/ubuntu/flora-project/frontend
chmod -R o+rX /home/ubuntu/flora-project/frontend/dist
```

---

## 8. Caddy: HTTPS automático

```bash
sudo tee /etc/caddy/Caddyfile > /dev/null <<'EOF'
flora-cafe.duckdns.org {
    encode gzip zstd

    # el backend: la API y las fotos subidas
    handle /api/* {
        reverse_proxy localhost:4000
    }
    handle /uploads/* {
        reverse_proxy localhost:4000
    }

    # el frontend ya compilado; cualquier ruta (/home, /orderList...) abre index.html
    handle {
        root * /home/ubuntu/flora-project/frontend/dist
        try_files {path} /index.html
        file_server
    }

    # fotos de hasta 5 MB y un poco mas de margen
    request_body {
        max_size 10MB
    }
}
EOF

sudo systemctl reload caddy
```

Abre **https://flora-cafe.duckdns.org**. La primera vez Caddy tarda unos segundos pidiendo el certificado; después el candado sale solo
y Caddy lo renueva sin que tengas que hacer nada.

Si no carga: `sudo journalctl -u caddy -n 50`. Lo más común es que falte abrir el 80/443 (pasos 1.1 y 3) o que DuckDNS no tenga la IP correcta.

---

## 9. Copias de seguridad diarias

El proyecto trae `backend/scripts/backup.sh` (base + fotos, borra las copias de más de 14 días):

```bash
cd ~/flora-project/backend
npm run backup           # prueba a mano: queda en backend/backups/
crontab -e               # y agrega esta linea al final (todos los dias a las 3 a.m.):
0 3 * * * cd /home/ubuntu/flora-project/backend && bash scripts/backup.sh >> backups/backup.log 2>&1
```

De vez en cuando bájate una copia a tu computador (si el servidor se daña, la copia también):

```bash
scp -i ~/Descargas/ssh-key-XXXX.key ubuntu@IP_PUBLICA:~/flora-project/backend/backups/flora-*.sql.gz ~/Documentos/
```

---

## 10. Publicar cambios nuevos

Cada vez que hagas merge a la rama que publicas:

```bash
cd ~/flora-project
git pull

# si hay migraciones nuevas, corre solo esas (ej: la 0044)
PGPASSWORD='CAMBIA_ESTA_CLAVE_LARGA' psql -h localhost -U flora -d flora -v ON_ERROR_STOP=1 -f backend/src/databases/migrations/0044_xxx.sql

cd backend && npm ci --omit=dev && sudo systemctl restart flora-backend
cd ../frontend && npm ci && npm run build
```

Caddy no hay que reiniciarlo: sirve el `dist` nuevo de una vez.

---

## Resumen de seguridad

- Solo quedan abiertos 22 (SSH con llave), 80 (redirige a HTTPS) y 443.
- La base no se ve desde internet.
- El `.env` no se sube a GitHub y tiene permisos `600`.
- Cambia la contraseña del admin inicial y usa un `JWT_SECRET` largo.
- `TRUST_PROXY=1` hace que el bloqueo por intentos y el registro de accesos usen la IP real de cada persona.

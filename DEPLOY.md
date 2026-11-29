# Subir Flora a un servidor gratis, con HTTPS y que no se caiga

Al terminar, Flora queda en una dirección tipo **https://flora-cafe.duckdns.org**, con candado, y se levanta sola si algo falla o si el servidor se reinicia.

| Pieza | Para qué | Costo |
| --- | --- | --- |
| **Oracle Cloud "Always Free"** | el servidor Linux (VM) donde vive todo | gratis |
| **DuckDNS** | el nombre `algo.duckdns.org` que apunta al servidor | gratis |
| **Caddy** | sirve la página, pasa `/api` al backend y pone el HTTPS solo (y lo renueva) | gratis |
| **PostgreSQL + Node.js** | la base y el backend, en el mismo servidor | gratis |
| **StatusCake** (o UptimeRobot) | revisa cada 5 minutos que Flora responda y te avisa al correo si no | gratis |

En la carpeta `deploy/` del proyecto ya están los archivos que se copian al servidor:

| Archivo | Qué es |
| --- | --- |
| `deploy/flora-backend.service` | el servicio que mantiene el backend prendido (se reinicia solo) |
| `deploy/Caddyfile` | la configuración de Caddy (HTTPS, página y API) |
| `deploy/actualizar.sh` | publica una versión nueva con un solo comando |
| `deploy/duckdns.sh` | mantiene DuckDNS apuntando a la IP del servidor |

> **¿Por qué no Render, Vercel o Netlify?** En sus planes gratis el disco se borra cada vez que el servicio se reinicia
> (se perderían las fotos) y la base gratis de Render se borra a los 30 días. Para Flora es mejor una VM propia.

> **La tarjeta en Oracle:** la piden al registrarse solo para verificar. Mientras uses solo lo marcado como **Always Free** no te cobran.

Cambia en toda la guía `flora-cafe` por el nombre que elijas en DuckDNS y `CAMBIA_ESTA_CLAVE_LARGA` por una clave tuya.

---

## 1. Crear el servidor en Oracle Cloud

1. Entra a <https://www.oracle.com/cloud/free/> y crea la cuenta. Elige una **región de inicio** cercana (ej. *Bogotá* o *São Paulo*); no se puede cambiar después.
2. **Compute → Instances → Create instance**.
3. **Name:** `flora`. **Image:** *Canonical Ubuntu 24.04*.
4. **Shape:** *Ampere → VM.Standard.A1.Flex* con **1 OCPU y 6 GB de RAM** (sobra para Flora y queda dentro de lo gratis).
   Si sale *"Out of capacity"*, prueba más tarde u otra *availability domain*, o usa **VM.Standard.E2.1.Micro** (1 GB de RAM; también sirve con la memoria swap del paso 3).
5. **SSH keys:** *Generate a key pair for me* y **descarga la llave privada** (`ssh-key-XXXX.key`). Guárdala bien: sin ella no entras.
6. **Create**. Cuando esté en verde (*Running*), copia la **Public IP address**.

### 1.1 Abrir los puertos 80 y 443 en Oracle

En la instancia: **Subnet → Security Lists → Default Security List → Add Ingress Rules**, dos reglas:

- Source `0.0.0.0/0`, TCP, puerto destino **80**
- Source `0.0.0.0/0`, TCP, puerto destino **443**

---

## 2. El nombre gratis en DuckDNS

1. Entra a <https://www.duckdns.org> con Google o GitHub.
2. Escribe el nombre (ej. `flora-cafe`) y dale **add domain**.
3. En **current ip** pon la IP pública de Oracle → **update ip**.
4. Copia el **token** que sale arriba en la página (lo usas en el paso 10.3).

---

## 3. Preparar el servidor

En tu computador:

```bash
chmod 600 ~/Descargas/ssh-key-XXXX.key
ssh -i ~/Descargas/ssh-key-XXXX.key ubuntu@IP_PUBLICA
```

Ya adentro:

```bash
# hora de Colombia (asi los cierres de caja y los reportes salen con la hora correcta)
sudo timedatectl set-timezone America/Bogota

# actualizar todo
sudo apt update && sudo apt upgrade -y

# las imagenes de Ubuntu de Oracle traen un firewall que bloquea 80 y 443: se abren
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo apt install -y iptables-persistent     # dile que SI guarde las reglas
sudo netfilter-persistent save

# 2 GB de memoria swap: si algun dia falta RAM, el servidor se pone lento en vez de matar el backend
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# parches de seguridad automaticos (si alguno necesita reiniciar, lo hace a las 4 a.m., cuando no hay clientes)
# fail2ban bloquea a quien intente adivinar la entrada por SSH
sudo apt install -y unattended-upgrades fail2ban
echo 'Unattended-Upgrade::Automatic-Reboot "true";' | sudo tee /etc/apt/apt.conf.d/51flora
echo 'Unattended-Upgrade::Automatic-Reboot-Time "04:00";' | sudo tee -a /etc/apt/apt.conf.d/51flora

# que los registros del sistema no llenen el disco
sudo sed -i 's/^#\?SystemMaxUse=.*/SystemMaxUse=200M/' /etc/systemd/journald.conf && sudo systemctl restart systemd-journald
```

### 3.1 Node.js 22, Git, PostgreSQL y Caddy

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git postgresql
sudo systemctl enable postgresql          # que la base arranque sola al prender el servidor

sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy

node -v && psql --version && caddy version   # las tres deben responder
```

---

## 4. Crear la base de datos

```bash
sudo -u postgres psql -c "CREATE USER flora WITH PASSWORD 'CAMBIA_ESTA_CLAVE_LARGA';"
sudo -u postgres psql -c "CREATE DATABASE flora OWNER flora;"
```

PostgreSQL solo escucha dentro del servidor; no se abre a internet.

---

## 5. Bajar el proyecto y correr las migraciones

```bash
cd ~
git clone https://github.com/victorinho23/flora-project.git
cd flora-project
git checkout dev

# todas las migraciones en orden (0001 ... 0046); se anotan en .migraciones-aplicadas
# para que deploy/actualizar.sh despues solo corra las nuevas
touch backend/.migraciones-aplicadas
for f in backend/src/databases/migrations/*.sql; do
  echo ">> $f"
  PGPASSWORD='CAMBIA_ESTA_CLAVE_LARGA' psql -h localhost -U flora -d flora -v ON_ERROR_STOP=1 -q -f "$f" || break
  basename "$f" >> backend/.migraciones-aplicadas
done
```

La migración `0023_insert_usuario_admin.sql` crea el administrador inicial. **Cámbiale la contraseña apenas entres.**

---

## 6. Configurar el backend

```bash
cd ~/flora-project/backend
npm ci --omit=dev
nano .env
```

Pega esto con tus datos (`Ctrl+O` guarda, `Ctrl+X` sale):

```ini
PORT=4000
DB_HOST=localhost
DB_PORT=5432
DB_USER=flora
DB_PASSWORD=CAMBIA_ESTA_CLAVE_LARGA
DB_NAME=flora

# frase larga y secreta (sacala con: openssl rand -hex 32)
JWT_SECRET=PEGA_AQUI_LA_FRASE
JWT_EXPIRES=8h

# la direccion publica, con https y sin / al final
FRONTEND_URL=https://flora-cafe.duckdns.org
PUBLIC_URL=https://flora-cafe.duckdns.org

# el backend queda detras de Caddy: asi el limite de intentos y el registro de accesos ven la IP real
TRUST_PROXY=1

# correo para el codigo de recuperar contraseña (Gmail: verificacion en 2 pasos + "contraseña de aplicacion")
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=tu_correo@gmail.com
SMTP_PASS=la_contraseña_de_aplicacion
MAIL_FROM=Flora <tu_correo@gmail.com>
```

```bash
chmod 600 .env
npm test                 # deben pasar todas
```

### 6.1 Dejar el backend siempre prendido

```bash
sudo cp ~/flora-project/deploy/flora-backend.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now flora-backend
curl http://localhost:4000/api/health   # debe decir {"ok":true,"db":true,...}
```

Con esto el backend arranca solo al prender el servidor, espera a PostgreSQL, y si se cae se vuelve a levantar en 3 segundos.
Para ver qué está pasando: `journalctl -u flora-backend -f`.

---

## 7. Compilar el frontend

```bash
cd ~/flora-project/frontend
cat > .env.production <<'EOF'
# a donde llama el frontend
VITE_API_URL=https://flora-cafe.duckdns.org/api
# la direccion que llevan los QR de las mesas (asi sirven en cualquier celular)
VITE_PUBLIC_URL=https://flora-cafe.duckdns.org
EOF
npm ci
npm run build

# Caddy necesita poder leer la carpeta dist
chmod o+x /home/ubuntu /home/ubuntu/flora-project /home/ubuntu/flora-project/frontend
chmod -R o+rX /home/ubuntu/flora-project/frontend/dist
```

---

## 8. HTTPS con Caddy

```bash
cd ~/flora-project
sed -i 's/flora-cafe.duckdns.org/TU_NOMBRE.duckdns.org/' deploy/Caddyfile   # solo si elegiste otro nombre
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile   # debe decir "Valid configuration"
sudo systemctl reload caddy
```

Abre **https://flora-cafe.duckdns.org**. La primera vez Caddy tarda unos segundos sacando el certificado; luego lo renueva solo.

---

## 9. Probar que todo quedó bien

- [ ] `https://flora-cafe.duckdns.org` abre con candado y puedes entrar.
- [ ] `https://flora-cafe.duckdns.org/api/health` responde `{"ok":true,"db":true,...}`.
- [ ] Creas una orden, la cobras y sale en el cierre de caja.
- [ ] Subes una foto de un plato y se ve.
- [ ] Imprimes el QR de una mesa (Configuración → QR de las mesas), lo escaneas con el celular **con datos móviles** y ves la carta;
      tocas "Llamar al mesero" y te llega el aviso.
- [ ] **Prueba de reinicio:** `sudo reboot`, espera 2 minutos y vuelve a abrir la página. Debe cargar sin que hagas nada.

---

## 10. Que no se caiga

Lo que ya quedó hecho con los pasos de arriba:

| Si pasa esto… | …Flora hace esto |
| --- | --- |
| el backend se cae | systemd lo levanta otra vez en 3 segundos |
| se reinicia el servidor | PostgreSQL, el backend y Caddy arrancan solos |
| el backend usa demasiada memoria | se reinicia solo (límite de 600 MB) en vez de tumbar el servidor |
| se acaba la RAM | la swap de 2 GB aguanta mientras tanto |
| se vence el certificado | Caddy lo renueva solo antes de que venza |
| el backend se está reiniciando | Caddy espera hasta 10 s en vez de mostrar error |
| sale un parche de seguridad | se instala solo y, si hace falta, reinicia a las 4 a.m. |
| alguien prueba claves por SSH | fail2ban lo bloquea |

### 10.1 Que te avise si se cae (monitor externo, gratis)

1. Crea una cuenta en **StatusCake** (<https://www.statuscake.com>, plan gratis, permite uso comercial) o en **UptimeRobot**
   (ojo: el plan gratis de UptimeRobot es solo para uso personal, no comercial).
2. Nuevo monitor **HTTP** a `https://flora-cafe.duckdns.org/api/health`, cada **5 minutos**, con alerta a tu correo.

Ese monitor revisa el backend y la base juntos; si algo falla te llega un correo.

### 10.2 Oracle apaga los servidores "dormidos"

Oracle puede detener las instancias **Always Free** que pasen **7 días** casi sin uso (CPU, red y memoria por debajo del 20 %).
Un restaurante pequeño gasta poco, así que puede pasar. Para que no te tome por sorpresa:

- El monitor del paso 10.1 te avisa el mismo día. La vuelves a prender en **Compute → Instances → Start**: todo arranca solo y no se pierde nada.
- Si te llega el correo de Oracle diciendo que tu instancia está *idle*, la forma que da Oracle para evitarlo es pasar la cuenta a
  **Pay As You Go**: los recursos Always Free siguen sin costo, pero ya no se los apagan. Si lo haces, crea una **alerta de presupuesto**
  de $1 en *Billing → Budgets* para enterarte si algo empieza a cobrar.

### 10.3 DuckDNS siempre con la IP correcta

Si el servidor se detiene y vuelve a arrancar, Oracle le puede cambiar la IP. Esto la actualiza sola cada 5 minutos:

```bash
crontab -e
# agrega esta linea (con tu nombre y tu token de DuckDNS):
*/5 * * * * DUCKDNS_DOMINIO=flora-cafe DUCKDNS_TOKEN=TU_TOKEN bash /home/ubuntu/flora-project/deploy/duckdns.sh >> /home/ubuntu/duckdns.log 2>&1
```

### 10.4 Copias de seguridad

```bash
crontab -e
# copia diaria a las 3 a.m. (base + fotos; borra las de mas de 14 dias)
0 3 * * * cd /home/ubuntu/flora-project/backend && bash scripts/backup.sh >> backups/backup.log 2>&1
```

Una vez por semana bájate la última copia a tu computador (si el servidor se pierde, la copia de adentro también):

```bash
scp -i ~/Descargas/ssh-key-XXXX.key "ubuntu@IP_PUBLICA:~/flora-project/backend/backups/flora-*.sql.gz" ~/Documents/Backups/
```

### 10.5 Revisar el disco de vez en cuando

```bash
df -h /        # si "Use%" pasa de 80 %, borra copias viejas o fotos que no se usen
```

---

## 11. Publicar una versión nueva

Cuando hagas merge a `dev`, en el servidor:

```bash
bash ~/flora-project/deploy/actualizar.sh
```

Ese comando hace copia de seguridad, baja los cambios, corre **solo las migraciones nuevas**, pasa las pruebas, compila el frontend,
reinicia el backend y revisa que responda. Si algo falla se detiene y te dice dónde mirar.
El reinicio del backend tarda unos 3 segundos; mejor hazlo cuando no estén cobrando.

---

## 12. Si algo no funciona

| Síntoma | Qué revisar |
| --- | --- |
| la página no abre | `sudo systemctl status caddy` y `sudo journalctl -u caddy -n 50`; que los puertos 80/443 estén abiertos (pasos 1.1 y 3); que DuckDNS tenga la IP correcta |
| abre pero no deja entrar o dice "error de red" | `curl http://localhost:4000/api/health`; `journalctl -u flora-backend -n 50`; que `VITE_API_URL` y `FRONTEND_URL` tengan la misma dirección con https |
| "la base de datos está desactualizada" | faltan migraciones: corre `deploy/actualizar.sh` |
| no se ven las fotos | `PUBLIC_URL` en el `.env` debe ser la dirección con https |
| el QR abre otra dirección | revisa `VITE_PUBLIC_URL` en `frontend/.env.production` y vuelve a compilar (`npm run build`) |
| no llegan los correos | usa la contraseña de aplicación de Gmail, no la normal; Oracle bloquea el puerto 25, por eso va el 587 |
| el servidor no responde ni por SSH | puede que Oracle lo haya detenido (10.2): **Compute → Instances → Start** |

## Resumen de seguridad

- Solo quedan abiertos 22 (SSH con llave y fail2ban), 80 (redirige a HTTPS) y 443.
- La base no se ve desde internet y el `.env` tiene permisos `600` (no se sube a GitHub).
- Cambia la contraseña del administrador inicial y usa un `JWT_SECRET` largo.
- `TRUST_PROXY=1` hace que el bloqueo por intentos y el registro de accesos usen la IP real de cada persona.

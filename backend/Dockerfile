# backend/Dockerfile
# imagen del backend de Flora para el servidor de la clase (igual que el proyecto de clase pero un poco mas liviana)
FROM node:20-slim

WORKDIR /app

# primero las dependencias para que docker las guarde en cache y no reinstale todo cada vez
COPY package*.json ./
RUN npm ci --omit=dev

# el resto del codigo (.dockerignore deja por fuera el .env, node_modules y las fotos)
COPY . .

# carpeta de las fotos; en el compose se monta un volumen aqui para que no se pierdan
RUN mkdir -p uploads && chown -R node:node /app
USER node

ENV NODE_ENV=production
EXPOSE 4000

# node directo (sin npm) para que le llegue el aviso de apagado y cierre bien las conexiones
CMD ["node", "src/server.js"]

# frontend/Dockerfile
# compila React con Vite y lo sirve con Nginx (igual que el proyecto de clase)

# etapa 1: compilar
FROM node:20-slim AS builder
WORKDIR /app

# direcciones que quedan metidas en la app al compilar
# /api porque el Nginx del servidor manda /api al backend del mismo dominio
ARG VITE_API_URL=/api
# la direccion publica es la que llevan los QR de las mesas
ARG VITE_PUBLIC_URL=https://grupo2.ricoprogramar.com
ENV VITE_API_URL=$VITE_API_URL VITE_PUBLIC_URL=$VITE_PUBLIC_URL

COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# etapa 2: servir lo compilado
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

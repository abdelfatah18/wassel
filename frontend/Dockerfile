# المرحلة 1: بناء الموقع
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
ARG VITE_ROOT_DOMAIN=""
ENV VITE_ROOT_DOMAIN=$VITE_ROOT_DOMAIN
RUN npx vite build

# المرحلة 2: Caddy بيقدّم الموقع وبيعمل HTTPS تلقائي
FROM caddy:2
COPY --from=build /app/dist /srv/app

# Glyphwalker as a container: Node builds the static site, nginx serves it.
#
#   docker compose up        then open http://localhost:8080
#
# Or without Compose:
#   docker build -t glyphwalker . && docker run --rm -p 8080:80 glyphwalker

ARG NODE_VERSION=22

# ---- build: compile the game into static files --------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app

# Dependencies first, so changing the game's source does not reinstall them.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# ---- serve: nginx with only the built files -----------------------------------------------------
FROM nginx:alpine

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
RUN rm -rf /usr/share/nginx/html/*
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget --quiet --spider http://127.0.0.1/healthz || exit 1

FROM node:24.13.0-bookworm-slim@sha256:4660b1ca8b28d6d1906fd644abe34b2ed81d15434d26d845ef0aced307cf4b6f AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/package.json
COPY server/package.json server/package.json
COPY shared/package.json shared/package.json
RUN npm ci
ARG CALLING_APP_BASE_PATH=/1to1callingapp/
ENV CALLING_APP_BASE_PATH=${CALLING_APP_BASE_PATH}
COPY tsconfig.base.json ./
COPY shared shared
COPY client client
RUN npm run build -w shared && npm run build -w client
FROM nginx:1.28.2-alpine@sha256:5b4900b042ccfa8b0a73df622c3a60f2322faeb2be800cbee5aa7b44d241649e AS runtime
COPY --from=build /app/client/dist /usr/share/nginx/html
COPY infrastructure/nginx/nginx.conf /etc/nginx/nginx.conf
COPY infrastructure/nginx/site.conf.template /etc/nginx/templates/site.conf.template
USER 101:101
EXPOSE 8443
HEALTHCHECK --interval=15s --timeout=3s CMD wget -q --no-check-certificate -O /dev/null https://127.0.0.1:8443/health/live || exit 1
CMD ["nginx", "-g", "daemon off;"]

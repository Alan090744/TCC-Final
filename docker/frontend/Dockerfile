FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY index.html ./
COPY html ./html
COPY css ./css
COPY js ./js
COPY assets ./assets
COPY videos ./videos
COPY vendor ./vendor
COPY scripts/secure-static-server.js ./scripts/secure-static-server.js

ENV FRONTEND_HOST=0.0.0.0
ENV FRONTEND_PORT=5520

EXPOSE 5520

CMD ["node", "scripts/secure-static-server.js"]

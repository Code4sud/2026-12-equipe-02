FROM node:22-alpine
WORKDIR /srv
COPY package*.json .
RUN npm ci
COPY . .
RUN npm run build
USER node
CMD ["node_modules/.bin/vite","preview","--host","0.0.0.0","--port","5173"]

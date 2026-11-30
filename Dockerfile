FROM node:22-alpine
ENV TZ=America/Sao_Paulo
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY tsconfig.json ./
COPY src ./src
RUN npm run build
EXPOSE 3000
CMD ["node", "dist/server.js"]

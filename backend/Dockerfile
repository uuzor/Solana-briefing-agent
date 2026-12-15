FROM node:20-alpine AS build
WORKDIR /app

COPY packages/shared/package*.json ./packages/shared/
RUN cd packages/shared && npm ci

COPY packages/shared/tsconfig.json ./packages/shared/
COPY packages/shared/src ./packages/shared/src
RUN cd packages/shared && npm run build

COPY backend/package*.json ./backend/
RUN cd backend && npm ci

COPY backend/tsconfig.json ./backend/
COPY backend/src ./backend/src
RUN cd backend && npm run build && npm prune --omit=dev

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/backend/package*.json ./backend/
COPY --from=build /app/backend/node_modules ./backend/node_modules
COPY --from=build /app/backend/dist ./backend/dist
WORKDIR /app/backend
EXPOSE 8080
CMD ["node", "dist/index.js"]

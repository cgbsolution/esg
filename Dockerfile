# ESG portal web image. Set this when you run it:
#   ESG_API_URL  where the ESG API runs, as seen from this container
FROM node:22-slim AS build
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /srv
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# git does not keep an empty public folder, so make sure there is one to copy.
RUN mkdir -p public \
    && npm run build \
    && npm prune --omit=dev \
    && rm -rf .next/cache

FROM node:22-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /srv
COPY --from=build /srv/package.json /srv/next.config.mjs ./
COPY --from=build /srv/node_modules node_modules
COPY --from=build /srv/public public
COPY --from=build --chown=node:node /srv/.next .next
USER node
EXPOSE 3021
CMD ["node_modules/.bin/next", "start", "-p", "3021"]

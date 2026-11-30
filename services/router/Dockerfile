# The routing service: the bundled server and the country's graph.
#
# Build it from the repository root, after `npm run router:build`, giving
# the folder that `npm run country:build` and `npm run country:places`
# wrote as the "data" context:
#
#   docker build -t greenpath-router -f services/router/Dockerfile \
#     --build-context data=<cache>/build/<date> services/router/dist
#
#   docker run -p 8080:8080 greenpath-router
#
# Nothing else is needed: the server has no dependencies left after the
# bundle. See docs/07-country-routing.markdown.
FROM node:24-slim

WORKDIR /app
COPY server.js ./server.js
COPY --from=data graph.bin manifest.json places.json /data/

ENV NODE_ENV=production \
    GRAPH_PATH=/data/graph.bin \
    PORT=8080
EXPOSE 8080
USER node
CMD ["node", "server.js"]

# The routing service: the bundled server and the country's data.
#
# `npm run router:image -- <build folder>` puts what it needs in
# services/router/image/ (git-ignored): server.js from `npm run router:build`,
# and graph.bin, manifest.json, places.json, towns.json and trees.bin from
# `npm run country:build`, `npm run country:places` and `npm run country:trees`. Then, from the repository root:
#
#   docker build --platform linux/amd64 -t greenpath-router:<date> \
#     -f services/router/Dockerfile services/router/image
#   npx wrangler containers push greenpath-router:<date>
#
# and put the pushed image's name in wrangler.jsonc (containers.image).
# See docs/07-country-routing.markdown.
FROM node:24-slim

WORKDIR /app
COPY server.js ./server.js
COPY graph.bin manifest.json places.json towns.json trees.bin /data/

ENV NODE_ENV=production \
    GRAPH_PATH=/data/graph.bin \
    PORT=8080
EXPOSE 8080
USER node
CMD ["node", "server.js"]

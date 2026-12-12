FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATA_DIR=/var/lib/two-am/db
WORKDIR /app

# A fresh named volume inherits this private, writable subdirectory.
RUN install -d -m 0700 -o node -g node /var/lib/two-am/db
COPY package.json server.js ./
COPY scripts/backup.js scripts/metrics.js scripts/moderate.js scripts/night-metrics.js ./scripts/
COPY lib/ ./lib/
COPY public/ ./public/
COPY docs/OFL.txt ./docs/OFL.txt

USER node
VOLUME ["/var/lib/two-am"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "--input-type=module", "-e", "const r = await fetch('http://127.0.0.1:' + process.env.PORT + '/healthz', {signal: AbortSignal.timeout(3000)}); if (!r.ok || !(await r.json()).ok) process.exit(1)"]
CMD ["node", "server.js"]

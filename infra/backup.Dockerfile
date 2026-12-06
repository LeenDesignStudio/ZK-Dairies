FROM node:22-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql-client ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY infra/scripts/archive.mjs infra/scripts/backup.mjs infra/scripts/restore.mjs /scripts/
WORKDIR /backups
CMD ["node", "/scripts/backup.mjs", "--loop"]

FROM denoland/deno:2.3.3

WORKDIR /app

# Copy source and cache all Deno & npm dependencies
COPY main.ts ./
COPY src ./src
RUN deno cache main.ts

# Copy assets and database schema
COPY assets ./assets
COPY db ./db
RUN mkdir -p /app/exports

ENV PORT=8080
ENV ASSETS_FOLDER_PATH=/app/assets
ENV EXPORTS_FOLDER_PATH=/app/exports

EXPOSE 8080

CMD ["run", "--allow-all", "main.ts", "--server"]

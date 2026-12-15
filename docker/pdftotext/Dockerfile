# PDF の変換に使う pdftotext（poppler-utils）。手元でも CI でも同じ版で動かす（scripts/pdftotext.ts）
FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils && rm -rf /var/lib/apt/lists/*
ENTRYPOINT ["pdftotext"]

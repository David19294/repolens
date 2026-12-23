"""Starts the API in production: ``python -m app.server``."""

import os

import uvicorn


def main() -> None:
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=int(os.environ.get("PORT") or 10000),
        # The cache and every limit live in memory, so there must be one process.
        # Being explicit also overrides Render's WEB_CONCURRENCY variable.
        workers=1,
        # Render sets FORWARDED_ALLOW_IPS=*, which would make uvicorn believe any
        # X-Forwarded-For header. app/rate_limit.py finds the client instead.
        proxy_headers=False,
        server_header=False,
    )


if __name__ == "__main__":
    main()

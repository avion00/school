"""Gunicorn settings for the API (HTTP) service. WebSockets run separately on
Daphne (the `realtime` service); Caddy routes /ws/* there.

Sizing: each worker process runs THREADS request threads and may hold one
database connection per thread (CONN_MAX_AGE), so keep
    WEB_CONCURRENCY x GUNICORN_THREADS + realtime + scheduler + spare
under PostgreSQL's max_connections (100 by default). The defaults (2 x CPU + 1
workers, capped at 8, x 4 threads) suit a single VPS.
"""
import multiprocessing
import os

bind = "0.0.0.0:8000"

# Threads let a worker keep serving while one request waits on the database.
worker_class = "gthread"
workers = int(os.environ.get("WEB_CONCURRENCY", min(multiprocessing.cpu_count() * 2 + 1, 8)))
threads = int(os.environ.get("GUNICORN_THREADS", 4))

# Kill and replace a worker stuck on one request; finish in-flight requests on deploys.
timeout = int(os.environ.get("GUNICORN_TIMEOUT", 60))
graceful_timeout = 30
keepalive = 5

# Recycle workers periodically so slow memory growth can't accumulate.
max_requests = 2000
max_requests_jitter = 200

# Caddy (on the private Docker network) is the only client; it sets X-Forwarded-*.
forwarded_allow_ips = "*"

# Logs on stdout/stderr for Docker; Django already logs requests as JSON.
accesslog = None
errorlog = "-"
loglevel = os.environ.get("LOG_LEVEL", "info").lower()

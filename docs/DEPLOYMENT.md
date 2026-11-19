# Deployment entry point

Follow [Docker deployment](DOCKER_DEPLOYMENT.md) for complete local/public HTTPS installation, certificate trust, DNS/IP binding, persistent data, TURN, proxy settings, verification and maintenance. Read [network requirements](NETWORK_REQUIREMENTS.md), [firewall matrix](FIREWALL_MATRIX.md) and [WAF/proxy integration](WAF_INTEGRATION.md) before a remote pilot.

The static Calling App build defaults to the deployed `/1to1callingapp/` mount for its HTML, JavaScript, CSS, and images. REST APIs, health checks, and Socket.IO use origin-root paths (`/api/*`, `/health/*`, and `/socket.io/*`) so the browser calls `https://host/api/auth/airline/login` even while the UI loads from `/1to1callingapp/`. The web server or reverse proxy must route those root API/signaling paths to the Calling App backend before Laravel's general `/api/*` fallback. Build a root-mounted Docker frontend with the Compose default (`CALLING_APP_BASE_PATH=/`); for a subpath Docker deployment, set `CALLING_APP_BASE_PATH=/1to1callingapp/` in the Compose interpolation environment before building. When building a static artifact manually, run `npm run build -w client` for the subpath default, or set `CALLING_APP_BASE_PATH=/` for a root mount. Deploy the generated `client/dist` contents under the matching public path.

For Apache with the Calling App Node service listening only on `127.0.0.1:5000`, enable `mod_proxy`, `mod_proxy_http`, and `mod_proxy_wstunnel`, then put equivalent `ProxyPass` rules in the HTTPS VirtualHost before Laravel's front-controller fallback. Route Calling App prefixes (`/api/auth/`, `/api/admin/`, `/api/airline/`, `/api/receiver/`, `/api/locations/`, `/api/calls/`, `/health/`, and `/socket.io/`) to the Node service. Keep unrelated Laravel routes such as `/api/login` on Laravel. For example:

```apache
ProxyPreserveHost On
ProxyPass        /api/auth/      http://127.0.0.1:5000/api/auth/
ProxyPassReverse /api/auth/      http://127.0.0.1:5000/api/auth/
ProxyPass        /api/admin/     http://127.0.0.1:5000/api/admin/
ProxyPassReverse /api/admin/     http://127.0.0.1:5000/api/admin/
ProxyPass        /api/airline/   http://127.0.0.1:5000/api/airline/
ProxyPassReverse /api/airline/   http://127.0.0.1:5000/api/airline/
ProxyPass        /api/receiver/  http://127.0.0.1:5000/api/receiver/
ProxyPassReverse /api/receiver/  http://127.0.0.1:5000/api/receiver/
ProxyPass        /api/locations/ http://127.0.0.1:5000/api/locations/
ProxyPassReverse /api/locations/ http://127.0.0.1:5000/api/locations/
ProxyPass        /api/calls/     http://127.0.0.1:5000/api/calls/
ProxyPassReverse /api/calls/     http://127.0.0.1:5000/api/calls/
ProxyPass        /health/        http://127.0.0.1:5000/health/
ProxyPassReverse /health/        http://127.0.0.1:5000/health/
ProxyPass        /socket.io/     ws://127.0.0.1:5000/socket.io/
ProxyPassReverse /socket.io/     ws://127.0.0.1:5000/socket.io/
```

The public site must allow same-origin API requests, cookies, and WebSocket upgrades. If Node runs on another host, replace the loopback target with its private address and retain the network boundary.

For Airline and Inline panels served by separate Calling App backend processes, configure both backends to use the signed Admin coordination API and the Admin application's existing database. Follow [shared coordination through the Admin API](COORDINATION_API.md); do not configure a direct Calling App database URL.

Production release remains blocked on an approved identity provider, production email delivery/provisioning and target-network relay/proxy tests. NODE_ENV=production fails closed. Docker development mode is not an approved production identity service.

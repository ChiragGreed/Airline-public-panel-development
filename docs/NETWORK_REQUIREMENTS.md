# Network requirements

Browser application and signaling use HTTPS/WSS TCP443 to one app authority. No public HTTP80, backend5000 or Vite5173 is published. A private Docker network connects ingress to backend using HTTP5000 within the same host; HTTPS-only refers to external network entry points. Separate-machine backend transport would need additional TLS/authenticated ingress and is not supplied.

Restricted clients can use TURN-over-TLS TCP443 to a dedicated TURN IP/name, with ICE_TRANSPORT_POLICY=relay. TURN is not HTTPS and cannot use an HTTP reverse-proxy location. The TURN host needs UDP49160?49200 for relay allocations; relay-to-relay traffic stays encrypted by WebRTC. These ports are not browser egress requirements in this mode. Some corporate proxies allow only HTTP over443 and need a reviewed TURN bypass/TCP tunnel policy. Forcing TCP can degrade media under loss compared with UDP.

Use separate app/TURN public IPs, DNS with valid SAN certificates, time synchronization for HMAC expiry, matching shared secrets, stable NAT mapping and hairpin routing for the self-relay peer allowlist. Split DNS must preserve the browser origin/certificate and reach the same signaling instance. Do not advertise unconfigured IPv6. Initial deployments support exactly one signaling/backend process and local persistent administration, with in-memory sessions/calls/queues.

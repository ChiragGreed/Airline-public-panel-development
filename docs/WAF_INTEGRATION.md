# HTTPS proxy and WAF integration

TLS re-encryption is recommended: client -> existing proxy/WAF443 -> origin Nginx443. Restrict origin source networks to that proxy and verify its upstream certificate using SNI calls.example.com. Layer-4 TLS passthrough can also reach Nginx directly. Keep one origin and backend authority.

Required HTTP behavior:

- Preserve path, query, Host, Origin and Cookie for the entire application. Do not strip socket.io's EIO/transport query parameters.
- Permit `/socket.io/` HTTP/1.1 Upgrade: websocket and Connection: upgrade, returning 101; allow continuous duplex frames and 3600s read/idle/send timeouts. The application currently uses WebSocket transport only.
- Forward REST JSON and X-Calling-App-Request unchanged; allow GET/POST/PATCH/DELETE used by administration. Reject foreign origins at the app as usual; no wildcard CORS is needed.
- Do not cache APIs/auth responses or WebSocket handshakes. Disable buffering, response transforms and injected challenge pages for established authenticated API/socket traffic. Do not retry non-idempotent mutation requests automatically.
- Retain Set-Cookie HttpOnly/Secure/SameSite=Strict; avoid cross-host redirects. Preserve normal user/browser controls and enforce rate policy without breaking receiver heartbeat/signaling.
- Set body/frame limits to support app's 16KiB JSON body and 70KB signaling cap (ingress allows80KiB). Configure a real client IP rule only for known trusted edge addresses; always overwrite client-supplied forwarding headers at the edge. Never log tokens/cookies/OTP or full signaling payloads.

The shipped ingress trusts no external XFF by default. Add set_real_ip_from for an exact WAF source address and real_ip_header X-Forwarded-For at the origin only if the WAF constructs a verified chain. The origin forwards one resolved remote_addr to the backend. Its trusted internal proxy IP is fixed in Compose. Without the real-IP rule the receiver queue displays the proxy IP and IP rate limits aggregate clients at that proxy.

TURN-over-TLS on turn.example.com:443 is a separate TCP service; it must bypass HTTP WAF/CDN routing and TLS HTTP inspection. Use direct DNS or approved layer4 TLS passthrough. Many egress appliances assume 443 means HTTP; allow actual TURN protocol or the call can signal successfully with no media.

The sample external-proxy.conf.example uses TLS verification and WebSocket upgrade. Replace upstream address, certificate paths and server name. Reload only after `nginx -t`. Real WAF/proxy/browser-origin and relay tests are required on the intended network.

Official reference: [Nginx WebSocket proxying](https://nginx.org/en/docs/http/websocket.html).

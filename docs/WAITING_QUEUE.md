# Location waiting queues

On dev, callers choose a location. An available permitted receiver desk takes the call; if all eligible desks are busy, the caller joins the location's shared waiting queue. The next eligible caller rings automatically at whichever desk becomes free. Waiting itself has no assigned media receiver and never adds participants to an existing call.

See [location routing](LOCATION_ROUTING.md) for exact admission, fairness, permissions, offline/reconnect behavior, API changes and testing. Queues allow ten tickets per location and five minutes of waiting. Ringing starts only at assignment with the environment's RING_TIMEOUT_SECONDS deadline (seconds only, default60, range5?120). Caller may leave; eligible receivers may decline visible waiting work. Caller disconnect/expiry removes the ticket. Receiver disconnect retains location waiting for another authorized desk/returning receiver.

## Metadata privacy

Registered receivers see only tickets at their location that they are permitted to serve. Names, connection IPs, references and elapsed wait appear in the corner; none of this grants media/call membership. Other locations, admins and callers cannot retrieve these details. Active media still has exactly two accepted participants.

Connection IP is server-observed, normalized for IPv4-mapped IPv6, and forwarded only by an exact configured trusted proxy using a single validated address. Edge Nginx overwrites client forwarding headers; additional WAF trust needs approved configuration. Without it, the display may show the proxy address. IPs are live in-memory metadata, cleared on termination and omitted from public call responses/caller updates/audit logs.

The earlier desk-specific workflow remains preserved on stable/desk-routing. Physical WAF/proxy/public network validation remains pending.

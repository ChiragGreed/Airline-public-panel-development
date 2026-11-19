# Firewall matrix: TLS443 client mode

| Source | Destination | Protocol/port | Policy |
|---|---|---|---|
| Approved browsers | App public/WAF IP | TCP443 HTTPS/WSS | Allow |
| WAF only | Origin app private IP | TCP443 HTTPS | Allow, verify certificate/SNI |
| Nginx container | Backend container | TCP5000 HTTP on private same-host network | Allow; no host publishing |
| Approved browsers | TURN public IP | TCP443 TURN TLS | Allow direct or L4 tunnel; no HTTP inspection |
| Relay host/approved relay peers | TURN relay IP/public NAT | UDP49160?49200 | Allow allocation return traffic/self relay, preserve NAT ports |
| Backend | Configured SMTP | Configured TCP port with TLS/STARTTLS | Optional testing delivery |
| Hosts | DNS/NTP/approved registries | Approved resolver/time/HTTPS | Provisioning/clock/update needs |
| Public clients | App80/5000/5173, TURN3478/5349 | Any | Deny in supplied TLS443-only setup |
| Operators | Host management | Approved SSH/VPN policy | Restrict; never expose Docker API |

No blanket LAN destination permission on TURN. Coturn denies all peers except exact approved relay address(es). Review IPv6 and public/private NAT topology explicitly. Actual target firewall approvals and physical network tests remain NOT TESTED.

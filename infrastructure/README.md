# Infrastructure

Frontend Nginx TLS ingress/static client, private backend including signaling, and dedicated Coturn TLS relay. Compose app/dev/integrated/TURN entry points are at repository root. Local certificate generation is in scripts/New-LocalCertificate.ps1. Secrets and leaf certificates are excluded from Git and Docker build context. See ../docs/DOCKER_DEPLOYMENT.md for setup, exact environment values, topology, verification and remaining production gates.

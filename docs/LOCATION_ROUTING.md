# Location-based routing (dev)

## Branches

`stable/desk-routing` preserves commit 6033c0f and the prior caller-selected-desk behavior. `main` remains unchanged. Location routing is developed on `dev`; do not merge it into main until its deployment changes have been reviewed. Both branches are published to origin.

## Caller and receiver workflow

An administrator creates a location, adds multiple receiver desks there and creates a receiver account assigned to each desk. Callers retain explicit allowed-desk permissions; grant the desks they may reach at that location. The caller selects **Location**, seeing counts of permitted available/busy/offline receivers. They no longer pick the destination receiver. The server synchronously reserves and rings every online, unreserved desk the caller is allowed to reach at that location. Each receiver sees the caller with that desk's own label.

Example: desks A and B share a location. Caller1 rings both A and B. The first desk to accept wins; the server binds the call to that receiver and immediately releases/dismisses the other desk. Caller2 then rings any available desk and Caller3 waits when all permitted desks are occupied. When an accepted call ends, the oldest compatible caller rings all currently free eligible desks. Receiver acceptance is mandatory before negotiation or TURN credentials; every active call still has exactly two participants.

Caller permissions never expand from choosing a location. If a caller is allowed only A, that caller waits while A is busy even when B is available. Administrators must grant every desk the caller may reach. The Admin Accounts table shows each caller's current desk access; use **Desk access** to change it. Saving permission changes revokes that caller's active sessions, so they must sign in again. Newly added desks do not silently grant existing callers access.

## Shared queue and fairness

Each location holds at most ten waiting tickets, with one active/waiting request per caller and a five-minute waiting deadline. A queued location ticket has no receiverId, receiverEndpointId, ringDeadline, peer connection or TURN access. Global queue positions update after cancellation, decline or promotion.

Free desks ring the oldest compatible caller together. If an older caller cannot use a free desk because of permissions, a later eligible caller may use it; the older caller keeps waiting for an authorized desk. New arrivals cannot jump an older compatible ticket. Dispatch occurs on call termination, desk decline/disconnect, receiver registration/reconnection and bounded server ticks. A single RING_TIMEOUT_SECONDS deadline covers the location ring. One desk may decline while other desks continue ringing; if all desks decline, the caller is notified that no receiver accepted. The first valid acceptance atomically chooses the sole receiver and releases all other ringing desks.

Waiting survives a receiver disconnect and can land on another eligible desk or a receiver returning before queue expiry. Accepted calls retain the existing reconnect grace and healthy-media behavior. All-offline locations reject new requests as unavailable. Caller disconnect/session expiry cancels their ticket. Queues/calls/sessions are in memory and reset at backend restart.

Moving a desk takes it out of the former location's future routing. Active calls stay bound to their existing participants; waiting calls use the current directory mapping. Removing the location/access cancels incompatible waiting requests. Receiver queue displays refresh on bounded ticks and contain only currently eligible calls at that receiver's current location.

## Notifications and authorization

Eligible registered receivers at a location see shared waiting callers in the corner: display name, server-observed connection IP, reference and elapsed wait. They may decline a waiting ticket they are permitted to serve. Visibility does not grant call membership or media access. Only a desk explicitly included in that call's server-created ringing target set may accept it. The first valid acceptance wins; other targets lose call access and cannot receive signaling, ICE or media configuration. Unrelated locations, unauthorized desks, callers and admins cannot view its waiting metadata. Cancelling/declining waiting work never releases an unrelated active desk.

Proxy IP rules, secure cookies, origin validation, session checks, request UUID deduplication, generation validation and accepted-only ICE remain unchanged. The backend stores no client-provided receiver assignment. A desk that disconnects during ringing is removed after the reconnect grace period; other eligible desks keep ringing. If a desk goes offline during reservation, it is skipped while the remaining desks can still ring. A queued ticket stays queued if no eligible desk could be reserved.

## API/contract changes

- GET `/api/locations/available`: caller-only locationId/name and permitted receiver counts plus location waiting count; admin addresses and account metadata are excluded.
- `call:initiate`: strict payload `{requestId, locationId, callReference?}`. Old receiverEndpointId requests are rejected.
- `location:status`: live permitted-location availability snapshots, deduplicated at one-second server ticks.
- CallSession includes locationId/locationName and, after assignment, receiverId/receiverEndpointId/deskName. AcceptedCall carries an assigned session.
- `call:queue` remains receiver-authorized and now includes eligible location waiting tickets. Media events/ICE routes still authorize only assigned, accepted participants.

Update frontend and backend together and reload/sign in after deployment. Old cached clients cannot send direct-desk initiation payloads to this version. The old receiver availability read endpoint remains for compatibility; it cannot initiate a direct-desk call.

## Local test and Docker

Sign in Receiver1 and Receiver2 in independent browser profiles. Both local desks initialize under Default location unless an administrator moves them. Caller1 and Caller2 already have both desk IDs authorized. Place a location call and verify both receiver profiles ring. Accept from one profile; the other should be dismissed, and the accepted call should connect only those two participants. Place another call while it is active to verify it waits, then end the active call and verify the next caller rings on the available desks.

For dev Docker images set APP_IMAGE_TAG=dev in ignored .env.docker, build/recreate with docker-compose.app.yml, and keep the existing local TLS TURN service. The stable 0.1.0 image tags remain available. Docker and native account directories remain independent. See DOCKER_DEPLOYMENT.md for HTTPS/trust configuration. Production authentication still fails closed.

Automated coverage includes simultaneous eligible-desk ringing, first-acceptance winner selection, loser cleanup, desk decline/disconnect, FIFO/permission compatibility, queue capacity/expiry and strict public location serialization. Independent-browser tests use genuine media with two receivers and three callers to verify accepted calls remain two-party, shared waiting panels and queue promotion. Exact executed results are recorded in DELIVERY.md.

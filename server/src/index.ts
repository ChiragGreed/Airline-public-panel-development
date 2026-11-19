import { createServer } from 'node:http';
import { createApp } from './app.js';
import { readEnv } from './config/env.js';
import { createLogger } from './utils/logger.js';
import { createAuthOptions } from './config/authBootstrap.js';
import { createSignaling } from './socket/signaling.js';
import { AdminApiCoordinator } from './services/adminApiCoordinator.js';
const env = readEnv(process.env);
const logger = createLogger(env.LOG_LEVEL);
const authOptions = await createAuthOptions(env, logger);
const coordinationUrl = env.CALLING_APP_COORDINATION_URL || env.LARAVEL_STAFF_API_BASE_URL || env.AIRLINE_API_BASE_URL;
const coordinator = env.CALLING_APP_NODE_ID ? new AdminApiCoordinator({
  baseUrl: coordinationUrl,
  namespace: env.CALLING_APP_COORDINATION_NAMESPACE,
  instanceId: env.CALLING_APP_NODE_ID,
  pollMs: env.CALLING_APP_COORDINATION_POLL_MS,
  clusterSecret: env.CALLING_APP_CLUSTER_SECRET,
}) : undefined;
if (coordinator) {
  await coordinator.checkSchema();
  await coordinator.touchInstance();
  authOptions.coordinator = coordinator;
  authOptions.clusterSecret = env.CALLING_APP_CLUSTER_SECRET;
}
const authPruneTimer = setInterval(() => { authOptions.service?.prune(); authOptions.staff?.prune(); }, 60000);
authPruneTimer.unref();
const server = createServer();
const signaling = createSignaling(authOptions, logger, env.RING_TIMEOUT_SECONDS * 1000, env.RECONNECT_GRACE_SECONDS * 1000);
const app = createApp(authOptions, signaling);
server.on('request', app);
signaling.io.attach(server);
server.listen(env.PORT, env.HOST, () => {
  logger.info({ port: env.PORT, host: env.HOST }, 'Calling App server started');
});
server.on('error', (error) => {
  logger.fatal({ err: error }, 'HTTP server failed');
  process.exitCode = 1;
});
let stopping = false;
function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  clearInterval(authPruneTimer);
  logger.info({ signal }, 'Shutting down');
  const deadline = setTimeout(() => {
    server.closeAllConnections();
    process.exitCode = 1;
  }, 10000);
  deadline.unref();
  signaling.close(() => {
    authOptions.service?.close();
    void coordinator?.close();
    clearTimeout(deadline);
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

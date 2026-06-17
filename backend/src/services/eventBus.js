import Redis from 'ioredis';
import { logger } from '../utils/logger.js';

// Dedicated pub/sub connections (cannot share with the main redis client)
const pubClient = new Redis(process.env.REDIS_URL, { lazyConnect: false });
const subClient = new Redis(process.env.REDIS_URL, { lazyConnect: false });

pubClient.on('error', (e) => logger.error('EventBus pub error', { error: e.message }));
subClient.on('error', (e) => logger.error('EventBus sub error', { error: e.message }));

// ── Publish ───────────────────────────────────────────────────────────────────
export async function publish(channel, payload) {
  try {
    await pubClient.publish(channel, JSON.stringify(payload));
  } catch (err) {
    logger.error('EventBus publish failed', { channel, error: err.message });
  }
}

export const CHANNELS = {
  event: (eventId) => `htp:live:event:${eventId}`,
  platform: () => 'htp:live:platform',
};

// ── Subscribe ─────────────────────────────────────────────────────────────────
// Map of channel → Set of SSE response objects
const subscribers = new Map();

subClient.on('message', (channel, message) => {
  const clients = subscribers.get(channel);
  if (!clients || clients.size === 0) return;
  // Forward to all connected SSE clients on this channel
  for (const res of clients) {
    try {
      res.write(`data: ${message}\n\n`);
    } catch { /* client disconnected */ }
  }
});

export function subscribe(channel, res) {
  if (!subscribers.has(channel)) {
    subscribers.set(channel, new Set());
    subClient.subscribe(channel).catch((e) =>
      logger.error('EventBus subscribe failed', { channel, error: e.message })
    );
  }
  subscribers.get(channel).add(res);
}

export function unsubscribe(channel, res) {
  const clients = subscribers.get(channel);
  if (!clients) return;
  clients.delete(res);
  if (clients.size === 0) {
    subscribers.delete(channel);
    subClient.unsubscribe(channel).catch(() => {});
  }
}

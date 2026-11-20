import EventEmitter from "node:events";
import express from "express";
import { requireAuth } from "../middlewares/authMiddleware.js";

const router = express.Router();
export const sseBus = new EventEmitter();
sseBus.setMaxListeners(500);

export function emitUserEvent(userId, eventName, data) {
  sseBus.emit(`user:${userId}`, { event: eventName, data });
}

router.get("/", requireAuth, (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ userId: req.user.id, ts: new Date().toISOString() })}\n\n`);

  const channel = `user:${req.user.id}`;
  const handler = (payload) => {
    res.write(`event: ${payload.event}\ndata: ${JSON.stringify(payload.data)}\n\n`);
  };
  sseBus.on(channel, handler);

  const heartbeat = setInterval(() => {
    res.write(": ping\n\n");
  }, 25000);

  req.on("close", () => {
    clearInterval(heartbeat);
    sseBus.off(channel, handler);
  });
});

export default router;


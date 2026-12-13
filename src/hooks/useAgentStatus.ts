"use client";

import { useEffect, useState } from "react";
import { API_URL } from "@/lib/chat-utils";

export type AgentStatus = "checking" | "online" | "offline";

const HEALTH_TIMEOUT_MS = 3_000;
const MIN_INTERVAL_MS = 5_000;
const DEFAULT_INTERVAL_MS = 30_000;

/**
 * Asks the backend's /health endpoint whether the agent is ready,
 * and checks again every intervalMs milliseconds (30s by default), minimum 5s.
 * Returns "checking" while the first request is in flight.
 */
export function useAgentStatus(intervalMs = DEFAULT_INTERVAL_MS): AgentStatus {
  const [status, setStatus] = useState<AgentStatus>("checking");

  useEffect(() => {
    let cancelled = false;
    let controller: AbortController | null = null;

    const check = async () => {
      const current = new AbortController();
      controller = current;
      const timer = setTimeout(() => current.abort(), HEALTH_TIMEOUT_MS);
      try {
        const res = await fetch(`${API_URL}/health`, { signal: current.signal });
        const data = await res.json();
        if (!cancelled) setStatus(res.ok && data.agent_ready ? "online" : "offline");
      } catch {
        if (!cancelled) setStatus("offline");
      } finally {
        clearTimeout(timer);
      }
    };

    check();
    const safeInterval = Number.isFinite(intervalMs) ? Math.max(intervalMs, MIN_INTERVAL_MS) : DEFAULT_INTERVAL_MS;
    const interval = setInterval(check, safeInterval);
    return () => {
      cancelled = true;
      controller?.abort();
      clearInterval(interval);
    };
  }, [intervalMs]);

  return status;
}

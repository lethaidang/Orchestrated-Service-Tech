const lastSent = new Map<string, number>();

export const SEND_COOLDOWN_MS = 4000;

export function sendCooldownRemaining(key: string, now = Date.now()) {
  const previous = lastSent.get(key);
  if (previous === undefined) return 0;
  const elapsed = now - previous;
  return elapsed >= SEND_COOLDOWN_MS ? 0 : SEND_COOLDOWN_MS - elapsed;
}

export function takeSendSlot(key: string, now = Date.now()) {
  const remaining = sendCooldownRemaining(key, now);
  if (remaining > 0) return remaining;
  lastSent.set(key, now);
  return 0;
}

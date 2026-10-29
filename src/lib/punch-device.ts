/** Random installation identifier, not a hardware attestation. Read only in browser event handlers. */
export function punchDeviceId() {
  const key = "nawah-punch-device";
  const stored = localStorage.getItem(key);
  if (stored) return stored;
  const id = crypto.randomUUID();
  localStorage.setItem(key, id);
  return id;
}
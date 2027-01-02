/**
 * Non-blocking Homelab Aaron Core Event Publisher.
 * Sends operational POS events (low stock, void/refund, shift Z-report)
 * to Aaron Core MQTT Hub when AARON_CORE_URL & AARON_API_KEY are configured.
 */

const AARON_URL = process.env.AARON_CORE_URL?.trim() || "";
const AARON_KEY = process.env.AARON_API_KEY?.trim() || "";

export async function publishAaronEvent(
  eventType: string,
  tenantId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  if (!AARON_URL || !AARON_KEY) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);

  try {
    await fetch(`${AARON_URL.replace(/\/+$/, "")}/api/mqtt/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Aaron-Key": AARON_KEY,
      },
      body: JSON.stringify({
        topic: `aaron/bro-pos/${tenantId}/${eventType}`,
        payload: {
          MCID: `bro-pos-${tenantId}`,
          event: eventType,
          tenant_id: tenantId,
          time: new Date().toISOString(),
          ...payload,
        },
        qos: 0,
        retained: false,
      }),
      signal: controller.signal,
    });
  } catch {
    // Non-blocking: kegagalan koneksi ke Aaron Core tidak boleh mengganggu POS
  } finally {
    clearTimeout(timeout);
  }
}

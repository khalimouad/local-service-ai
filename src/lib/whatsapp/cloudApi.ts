import crypto from "crypto";

const GRAPH_API_VERSION = "v21.0";

/**
 * Verifies Meta's x-hub-signature-256 HMAC-SHA256 header against the raw request body.
 */
export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const appSecret = process.env.META_APP_SECRET;
  if (!appSecret) {
    console.error("[WhatsApp] META_APP_SECRET is not configured.");
    return false;
  }

  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }

  const receivedHex = signatureHeader.slice("sha256=".length).trim();
  const expectedHex = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  const receivedBuf = Buffer.from(receivedHex, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  if (receivedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(receivedBuf, expectedBuf);
}

export interface SendWhatsAppTextParams {
  phoneNumberId: string;
  accessToken: string;
  to: string;
  body: string;
}

/**
 * Sends a plain text message via the Meta WhatsApp Cloud API (Graph API v21.0).
 */
export async function sendWhatsAppTextMessage(
  params: SendWhatsAppTextParams
): Promise<{ ok: boolean; status: number; error?: string }> {
  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${encodeURIComponent(
    params.phoneNumberId
  )}/messages`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: params.to,
      type: "text",
      text: {
        preview_url: false,
        body: params.body,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "Unknown Graph API error");
    console.error("[WhatsApp] Graph API send failed:", response.status, errText);
    return { ok: false, status: response.status, error: errText };
  }

  return { ok: true, status: response.status };
}

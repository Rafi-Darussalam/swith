const DEFAULT_WHATSAPP_MESSAGE =
  "Halo, saya ingin koordinasi pengambilan barang melalui Swith.";
const WHATSAPP_URL_BASE = "https://wa.me/";
const NORMALIZED_WHATSAPP_NUMBER_PATTERN = /^62[0-9]{8,12}$/u;

/**
 * Builds the fixed Swith contact link from an already-normalized Indonesian
 * WhatsApp number. The message and URL origin are intentionally not configurable.
 */
export const buildWhatsappUrl = (normalizedNumber: string): string => {
  if (!NORMALIZED_WHATSAPP_NUMBER_PATTERN.test(normalizedNumber)) {
    throw new Error("WhatsApp number must be a normalized Indonesian number.");
  }

  return `${WHATSAPP_URL_BASE}${normalizedNumber}?text=${encodeURIComponent(
    DEFAULT_WHATSAPP_MESSAGE,
  )}`;
};

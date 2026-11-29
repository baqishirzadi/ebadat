export const SUPPORT_WHATSAPP_NUMBER = '93787506666';
export const SUPPORT_WHATSAPP_DISPLAY_NUMBER = '+93 787 50 66 66';
/** Local gate for the supporters admin sheet; server RPCs also require this PIN. */
export const SUPPORT_ADMIN_PIN = '0852';

export function buildSupportWhatsAppUrl(message: string): string {
  return `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message.trim())}`;
}

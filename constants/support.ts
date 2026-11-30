export const SUPPORT_WHATSAPP_NUMBER = '93787506666';
export const SUPPORT_WHATSAPP_DISPLAY_NUMBER = '+93 787 50 66 66';
export const SUPPORT_WHATSAPP_LOCAL_DISPLAY = '0787 50 66 66';

export const SADAQAH_WHATSAPP_NUMBER = '93786865350';
export const SADAQAH_WHATSAPP_DISPLAY_NUMBER = '0786 86 5350';

/** Local gate for the supporters admin sheet; server RPCs also require this PIN. */
export const SUPPORT_ADMIN_PIN = '0852';

/** Keep phone digit groups in visual LTR order inside RTL sentences. */
export function isolateLtrPhone(phone: string): string {
  return `\u2066${phone}\u2069`;
}

export function buildSupportWhatsAppUrl(
  message: string,
  number: string = SUPPORT_WHATSAPP_NUMBER,
): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message.trim())}`;
}

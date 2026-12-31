/**
 * Opens WhatsApp directly with a pre-filled message for an Indian mobile number.
 * Falls back cleanly to copying text if no valid phone number is present.
 */
export function openWhatsAppMessage(mobile: string | undefined, message: string): boolean {
  const digits = (mobile || '').replace(/\D/g, '');
  const formattedPhone =
    digits.length === 10
      ? `91${digits}`
      : digits.length === 12 && digits.startsWith('91')
        ? digits
        : '';

  const encoded = encodeURIComponent(message);
  if (formattedPhone) {
    window.open(`https://wa.me/${formattedPhone}?text=${encoded}`, '_blank', 'noopener,noreferrer');
    return true;
  }

  if (navigator.clipboard) {
    navigator.clipboard.writeText(message).catch(() => {});
  }
  window.open(`https://wa.me/?text=${encoded}`, '_blank', 'noopener,noreferrer');
  return false;
}

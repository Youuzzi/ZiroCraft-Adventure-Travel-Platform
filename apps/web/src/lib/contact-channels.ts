const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, '');

export function getWhatsAppNumber() {
  return whatsappNumber && whatsappNumber.length >= 8 ? whatsappNumber : null;
}

export function getWhatsAppHref(message: string) {
  const number = getWhatsAppNumber();
  if (!number) return null;

  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

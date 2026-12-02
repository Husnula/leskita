const rawNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "62XXXXXXXXXX";
const normalizedNumber = rawNumber.replace(/[^0-9]/g, "") || "62XXXXXXXXXX";

export const WHATSAPP_URL = `https://wa.me/${normalizedNumber}?text=${encodeURIComponent(
  "Halo, saya mau coba gratis LesKita"
)}`;

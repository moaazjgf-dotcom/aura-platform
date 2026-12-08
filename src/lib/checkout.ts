import type { AppConfigData } from "@/types";

export interface CheckoutPayload {
  orderCode: string;
  packageName: string;
  price: number;
  studentName: string;
  phone: string;
}

export function buildCheckoutLink(
  channel: "telegram" | "whatsapp",
  config: AppConfigData,
  payload: CheckoutPayload,
): string {
  const message = [
    `طلب اشتراك جديد في ${config.branding.platformName} | ${config.branding.platformNameEn}`,
    `رقم الطلب: ${payload.orderCode}`,
    `الباقة: ${payload.packageName}`,
    `السعر: ${payload.price} جنيه`,
    `اسم الطالب: ${payload.studentName}`,
    `رقم الهاتف: ${payload.phone}`,
    `برجاء التفعيل فوراً.`,
  ].join("\n");
  const encoded = encodeURIComponent(message);

  if (channel === "whatsapp") {
    const custom = config.contact.whatsappLink.trim();
    if (custom) return `${custom}${custom.includes("?") ? "&" : "?"}text=${encoded}`;
    const number = config.contact.whatsappNumber.replace(/[^0-9]/g, "");
    return number ? `https://wa.me/${number}?text=${encoded}` : "";
  }

  const custom = config.contact.telegramLink.trim();
  if (custom) return `${custom}${custom.includes("?") ? "&" : "?"}text=${encoded}`;
  const username = config.contact.telegramUsername.replace(/^@/, "").trim();
  return username ? `https://t.me/${username}?text=${encoded}` : "";
}

export function buildSupportLink(channel: "telegram" | "whatsapp", config: AppConfigData): string {
  if (channel === "whatsapp") {
    const custom = config.contact.whatsappLink.trim();
    if (custom) return custom;
    const number = config.contact.whatsappNumber.replace(/[^0-9]/g, "");
    return number ? `https://wa.me/${number}` : "";
  }
  const custom = config.contact.telegramLink.trim();
  if (custom) return custom;
  const username = config.contact.telegramUsername.replace(/^@/, "").trim();
  return username ? `https://t.me/${username}` : "";
}

export function nextOrderCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 4; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `ORD-${out}`;
}

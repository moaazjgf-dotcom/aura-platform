export function buildLink(
  channel: "telegram" | "whatsapp",
  primary: string,
  custom: string,
): string {
  const trimmedCustom = (custom ?? "").trim();
  if (trimmedCustom) return trimmedCustom;
  if (channel === "telegram") {
    const username = (primary ?? "").replace(/^@/, "").replace(/^https?:\/\/t\.me\//, "").trim();
    return username ? `https://t.me/${username}` : "";
  }
  const number = (primary ?? "").replace(/[^0-9]/g, "");
  return number ? `https://wa.me/${number}` : "";
}

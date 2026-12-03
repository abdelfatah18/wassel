// بيختار لون الكتابة (أبيض أو غامق) اللي بيبان كويس فوق لون المتجر
export const DEFAULT_COLOR = "#1d4e89";
export const validColor = (c?: string) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : DEFAULT_COLOR);

export function readableOn(hex: string): string {
  const n = parseInt(validColor(hex).slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "#14213d" : "#ffffff";
}

const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });

/** Tách theo ký tự hiển thị để dấu tiếng Việt tổ hợp không bị tính thành 2 ký tự. */
export const graphemes = (s: string): string[] => [...segmenter.segment(s)].map((g) => g.segment);
export const graphemeLength = (s: string): number => graphemes(s).length;

/**
 * Chuẩn hóa tên người chơi (ADR-12): NFC, bỏ khoảng trắng hai đầu, cắt ở `maxGraphemes` ký tự hiển thị
 * và không vượt `maxCodeUnits` đơn vị UTF-16 (giới hạn của Security Rules). Không cắt giữa dấu.
 * Client gọi khi gõ; host gọi lại khi nhận roster.
 */
export function normalizeName(raw: string, maxGraphemes: number, maxCodeUnits: number): string {
  let out = '';
  let n = 0;
  for (const g of graphemes(raw.normalize('NFC').trim())) {
    if (n >= maxGraphemes || out.length + g.length > maxCodeUnits) break;
    out += g;
    n++;
  }
  return out.trimEnd();
}

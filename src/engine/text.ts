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

/** Bỏ dấu, chữ thường, gộp khoảng trắng: dùng để so tên. */
export const foldName = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** A07: tên chứa một từ/cụm từ bị chặn (so trọn từ, sau khi bỏ dấu). */
export function isBlockedName(name: string, blocked: readonly string[]): boolean {
  const n = ` ${foldName(name)} `;
  return blocked.some((w) => {
    const f = foldName(w);
    return f !== '' && n.includes(` ${f} `);
  });
}

/** Đọc config/blocked-names.txt: bỏ dòng trống và dòng chú thích #. */
export const parseBlockedNames = (txt: string): string[] =>
  txt
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('#'));

/** A06: tên trùng (không phân biệt hoa thường) thì thêm " 2", " 3"… vẫn trong giới hạn độ dài. */
export function dedupeName(
  name: string,
  taken: readonly string[],
  maxGraphemes: number,
  maxCodeUnits: number,
): string {
  const used = new Set(taken.map((t) => t.toLowerCase()));
  if (!used.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) {
    const suffix = ` ${i}`;
    const base = normalizeName(name, maxGraphemes - suffix.length, maxCodeUnits - suffix.length);
    const candidate = base + suffix;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
}

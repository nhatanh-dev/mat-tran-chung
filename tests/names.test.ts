import { describe, expect, it } from 'vitest';
import { balance } from '../src/engine/balance';
import { graphemeLength, normalizeName } from '../src/engine/text';

const { nameMaxGraphemes: G, nameMaxCodeUnits: U } = balance.roles;
const norm = (s: string) => normalizeName(s, G, U);

describe('normalizeName (ADR-12)', () => {
  it('A04 tên chỉ có khoảng trắng thành rỗng', () => {
    expect(norm('   \t ')).toBe('');
  });

  it('A05 cắt ở 16 ký tự hiển thị, không cắt giữa dấu tiếng Việt', () => {
    expect(norm('Huỳnh Thị Phượng')).toBe('Huỳnh Thị Phượng');
    const cut = norm('Nguyễn Thị Phượng Hoàng');
    expect(graphemeLength(cut)).toBe(16);
    expect(cut).toBe('Nguyễn Thị Phượn');
  });

  it('A05 chuẩn hóa NFC: tên gõ dạng tổ hợp (NFD) giống tên dựng sẵn', () => {
    const nfd = 'Huỳnh Thị Phượng'.normalize('NFD');
    expect(nfd.length).toBeGreaterThan(16);
    expect(norm(nfd)).toBe('Huỳnh Thị Phượng'.normalize('NFC'));
  });

  it('không vượt giới hạn UTF-16 của Security Rules dù ký tự hiển thị chưa tới 16', () => {
    const family = '👨‍👩‍👧'; // 1 ký tự hiển thị, 8 đơn vị UTF-16
    const out = norm(family.repeat(10));
    expect(out.length).toBeLessThanOrEqual(U);
    expect(out).toBe(family.repeat(4));
  });

  it('bỏ khoảng trắng thừa ở cuối sau khi cắt', () => {
    expect(norm('Trần Văn Minh   Anh')).toBe('Trần Văn Minh');
  });
});

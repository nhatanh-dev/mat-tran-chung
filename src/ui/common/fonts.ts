// Font đóng gói (ADR-7): tự đăng ký FontFace để có font-display: block (CSS của fontsource dùng swap).
import latin400 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-400-normal.woff2';
import latin600 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-600-normal.woff2';
import latin800 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-800-normal.woff2';
import vi400 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-400-normal.woff2';
import vi600 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-600-normal.woff2';
import vi800 from '@fontsource/be-vietnam-pro/files/be-vietnam-pro-vietnamese-800-normal.woff2';

export const FONT_FAMILY = 'Be Vietnam Pro';

// unicode-range chép từ @fontsource/be-vietnam-pro/{latin,vietnamese}-400.css
const LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const VIETNAMESE =
  'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB';

const FACES: [string, string, string][] = [
  [latin400, '400', LATIN],
  [latin600, '600', LATIN],
  [latin800, '800', LATIN],
  [vi400, '400', VIETNAMESE],
  [vi600, '600', VIETNAMESE],
  [vi800, '800', VIETNAMESE],
];

/** Nạp đủ 3 độ đậm trước khi hiện màn đầu, để không bao giờ đổi font giữa chừng. */
export async function loadFonts(): Promise<void> {
  const faces = FACES.map(
    ([url, weight, unicodeRange]) =>
      new FontFace(FONT_FAMILY, `url(${url}) format('woff2')`, { weight, unicodeRange, display: 'block' }),
  );
  for (const f of faces) document.fonts.add(f);
  await Promise.all(faces.map((f) => f.load()));
  await document.fonts.ready;
}

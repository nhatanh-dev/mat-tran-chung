# Quyết định kỹ thuật (ADR)

Các ADR-1 đến ADR-8 nằm ở `docs/05-architecture.md` mục 1. Quyết định mới phát sinh khi triển khai ghi tiếp bên dưới theo mẫu.

## ADR-9 · Vite `base: './'` thay cho `/{tên-repo}/`
- **Bối cảnh:** `05` mục 9 đặt `base` = `/{tên-repo}/`, nhưng tên repo GitHub chưa chốt.
- **Quyết định:** dùng đường dẫn tương đối `./`. Hai trang `index.html`, `host.html` nằm cùng cấp nên tài nguyên luôn đúng.
- **Hệ quả:** chạy được ở mọi đường dẫn (GitHub Pages, `vite preview`, thư mục local) mà không cần sửa cấu hình khi đổi tên repo.

## ADR-10 · Tự đăng ký `FontFace` thay vì import CSS của fontsource
- **Bối cảnh:** `06` mục 3 yêu cầu `font-display: block`; CSS của `@fontsource/be-vietnam-pro` dùng `swap`.
- **Quyết định:** `src/ui/common/fonts.ts` import 6 file woff2 (latin + vietnamese × 400/600/800) và tạo `FontFace` với `display: 'block'`, gọi `load()` rồi chờ `document.fonts.ready`. `<body>` ẩn tới khi có lớp `fonts-ready`.
- **Hệ quả:** tổng font 112 KB (< 150 KB). Khi nâng phiên bản fontsource phải chép lại `unicode-range` từ CSS của gói. Ký tự `→` (U+2192) không có trong font nên rơi về font hệ thống; ở M2 thay bằng biểu tượng SVG.

## ADR-11 · `tsx` cho script Node (`sim`, `loadtest`)
- **Bối cảnh:** engine import JSON và dùng import không đuôi file (kiểu bundler), Node thuần không chạy trực tiếp được.
- **Quyết định:** chạy `tools/*` bằng `tsx`.
- **Hệ quả:** bot và load test dùng chung code engine mà không cần bước build riêng.

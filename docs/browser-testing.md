# Kiểm thử trình duyệt

Từ thư mục gốc, cài dependency và Chromium của Playwright

```bash
yarn install --frozen-lockfile
yarn workspace @tour/backend test:browser:install
yarn test:frontend
```

Trên Windows PowerShell có thể dùng `yarn.cmd` nếu PowerShell chặn `yarn.ps1`. Dừng các tiến trình đang dùng cổng 3000, 5000 và 5001 trước khi chạy.

Bộ kiểm thử tự mở Next ở chế độ development, API và MongoDB tạm. Không dùng dữ liệu MongoDB của dự án. TinyMCE được phục vụ từ dependency đã cài trong lúc kiểm thử, tránh phụ thuộc kết nối Tiny Cloud. Chế độ kiểm thử dùng khóa GPL cho bản TinyMCE cục bộ. Khi triển khai thực tế, chọn giấy phép TinyMCE phù hợp với dự án.

Nếu môi trường đã có Chromium tương thích, đặt `PLAYWRIGHT_CHROMIUM_EXECUTABLE` thành đường dẫn tới file thực thi. Ví dụ PowerShell

```powershell
$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE = "C:\\path\\to\\chrome.exe"
yarn test:frontend
```

Trên Linux có thể cần cài thư viện hệ thống theo hướng dẫn của Playwright. Nếu muốn kiểm thử bản production, build Next với `NEXT_PUBLIC_TINYMCE_LICENSE_KEY=gpl` trong môi trường kiểm thử rồi đặt `FRONTEND_TEST_MODE=production`. Build này chỉ dành cho kiểm thử.

Nếu CDN Playwright không truy cập được trên Linux, có thể cài Chromium tương thích từ npm trong thư mục tạm. Phiên bản dưới đây khớp Chromium 148 của Playwright 1.60

```bash
npm install --prefix /tmp/tour-chromium --no-save --no-package-lock @sparticuz/chromium@148.0.0
export PLAYWRIGHT_CHROMIUM_EXECUTABLE="$(node -e 'require("/tmp/tour-chromium/node_modules/@sparticuz/chromium").executablePath().then(console.log)')"
yarn test:frontend
```

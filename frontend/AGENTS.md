<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Phong cách TSX của chủ dự án

- Viết JSX trong `return` thành các dòng rõ ràng, thụt lề 2 khoảng trắng theo cây phần tử. Với cây JSX nhiều phần tử, dùng `return (` và đóng `);` ở dòng riêng.
- Không dồn nhiều thẻ, điều kiện JSX, callback `map` hoặc nút/form thành một dòng dài. Phần tử con nằm ở dòng riêng; thuộc tính của thẻ có nhiều props tách từng dòng.
- Callback xử lý có nhiều bước phải có khối `{}` và xuống dòng, giữ cách đặt tên và logic hiện có.
- Dùng cấu hình `.prettierrc.json`: chạy `yarn format:tsx`, kiểm tra bằng `yarn format:tsx:check`. Giữ nguyên văn bản, khoảng trắng hiển thị, props, giao diện và nghiệp vụ khi chỉ định dạng.
- Không tự thay thư viện, component hoặc thiết kế để làm code ngắn hơn.

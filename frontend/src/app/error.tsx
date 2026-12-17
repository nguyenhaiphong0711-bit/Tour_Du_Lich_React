"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="panel"><h1>Chưa tải được dữ liệu</h1><p>Vui lòng kiểm tra kết nối API hoặc thử lại sau.</p><button onClick={reset}>Thử lại</button></div>;
}

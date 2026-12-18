"use client";
export default function ErrorPage({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section
      className="panel empty-state"
      role="alert"
    >
      <h1>Chưa tải được trang</h1>
      <p>Vui lòng thử lại sau ít phút.</p>
      <button onClick={reset}>Thử lại</button>
    </section>
  );
}

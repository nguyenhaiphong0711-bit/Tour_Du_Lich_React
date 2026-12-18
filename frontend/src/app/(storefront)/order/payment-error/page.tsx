import Link from "next/link";

export default function PaymentError() {
  return (
    <section
      className="container"
      style={{ padding: "80px 20px", textAlign: "center" }}
    >
      <h1>Chưa thể xác nhận thanh toán</h1>
      <p>
        Thông tin thanh toán chưa hợp lệ. Vui lòng kiểm tra trạng thái đơn hàng
        hoặc liên hệ để đối soát trước khi thanh toán lại.
      </p>
      <Link href="/cart">Về giỏ hàng</Link>
    </section>
  );
}

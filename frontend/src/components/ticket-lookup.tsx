"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";

type Ticket = {
  orderCode: string;
  tourName: string;
  departureDate?: string;
  cityName: string;
  checkedIn: boolean;
  guests: number;
};

export default function TicketLookup({ token }: { token: string }) {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Ticket>("/travel/tickets/scan/" + encodeURIComponent(token))
      .then((result) => setTicket(result.data || null))
      .catch((reason) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "Không thể tải thông tin vé."
        )
      );
  }, [token]);
  return (
    <main
      className="container"
      style={{ maxWidth: 720, paddingTop: 48, paddingBottom: 64 }}
    >
      <section className="panel">
        <p className="eyebrow">VÉ ĐIỆN TỬ · TOUR DU LỊCH</p>
        <h1>Thông tin chuyến đi</h1>
        {error ? (
          <p role="alert">{error}</p>
        ) : !ticket ? (
          <p>Đang xác minh vé…</p>
        ) : (
          <dl className="customer-receipt-details">
            <div>
              <dt>Tour</dt>
              <dd>{ticket.tourName}</dd>
            </div>
            <div>
              <dt>Mã đơn</dt>
              <dd>{ticket.orderCode}</dd>
            </div>
            <div>
              <dt>Ngày khởi hành</dt>
              <dd>
                {ticket.departureDate
                  ? new Date(ticket.departureDate).toLocaleDateString("vi-VN", {
                      timeZone: "Asia/Ho_Chi_Minh"
                    })
                  : "Liên hệ điều hành"}
              </dd>
            </div>
            <div>
              <dt>Điểm đón</dt>
              <dd>{ticket.cityName}</dd>
            </div>
            <div>
              <dt>Số khách</dt>
              <dd>{ticket.guests}</dd>
            </div>
            <div>
              <dt>Trạng thái vé</dt>
              <dd>{ticket.checkedIn ? "Đã check-in" : "Chưa check-in"}</dd>
            </div>
          </dl>
        )}
        <p className="muted">
          Trang này chỉ hiển thị thông tin vé; nhân viên điều hành xác nhận
          check-in tại điểm tập trung.
        </p>
      </section>
    </main>
  );
}

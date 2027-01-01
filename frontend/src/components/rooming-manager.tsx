"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";

type RoomType = "single" | "double" | "twin" | "triple" | "family";
type GuestRef = { orderId: string; personId: string };
type Room = {
  code: string;
  roomType: RoomType;
  capacity: number;
  notes: string;
  guests: GuestRef[];
};
type Departure = {
  departureId: string;
  tourId: string;
  tourName: string;
  departureDate?: string | null;
  orderCount: number;
  travelerCount: number;
};
type Guest = GuestRef & {
  orderCode: string;
  bookerName: string;
  name: string;
  type: string;
  pickup: string;
  roomCode: string;
};
type HotelOption = {
  id: string;
  hotelName: string;
  service: string;
  serviceDate: string;
  status: string;
};
type RoomingData = {
  departureId: string;
  version: number;
  hotelAssignmentId: string;
  rooms: Room[];
  guests: Guest[];
  hotels: HotelOption[];
};

const roomTypeLabels: Record<RoomType, string> = {
  single: "Một giường đơn",
  double: "Giường đôi",
  twin: "Hai giường đơn",
  triple: "Ba người",
  family: "Gia đình"
};

const guestKey = (guest: GuestRef) => `${guest.orderId}:${guest.personId}`;

const dateLabel = (value?: string | null) => {
  if (!value) return "Chưa có ngày";
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? "Chưa có ngày"
    : date.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
};

const blankRooming = (): RoomingData => ({
  departureId: "",
  version: 0,
  hotelAssignmentId: "",
  rooms: [],
  guests: [],
  hotels: []
});

export default function RoomingManager() {
  const [departures, setDepartures] = useState<Departure[]>([]);
  const [departureId, setDepartureId] = useState("");
  const [rooming, setRooming] = useState<RoomingData>(blankRooming);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    api<{ departures: Departure[] }>("/admin/operations/rooming")
      .then((result) => {
        if (!active) return;
        const rows = result.data?.departures || [];
        setDepartures(rows);
        setDepartureId(rows[0]?.departureId || "");
      })
      .catch((reason) => {
        if (active) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Không tải được lịch khởi hành."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!departureId) {
      setRooming(blankRooming());
      return;
    }

    let active = true;
    setLoading(true);
    setError("");
    api<RoomingData>(
      `/admin/operations/rooming/${encodeURIComponent(departureId)}`
    )
      .then((result) => {
        if (active) setRooming(result.data || blankRooming());
      })
      .catch((reason) => {
        if (active) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Không tải được danh sách phòng."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [departureId]);

  const updateRoom = (index: number, patch: Partial<Room>) => {
    setRooming((current) => ({
      ...current,
      rooms: current.rooms.map((room, roomIndex) =>
        roomIndex === index ? { ...room, ...patch } : room
      )
    }));
  };

  const moveGuest = (guest: Guest, roomCode: string) => {
    setRooming((current) => {
      const rooms = current.rooms.map((room) => ({
        ...room,
        guests: room.guests.filter((item) => guestKey(item) !== guestKey(guest))
      }));
      if (roomCode) {
        const target = rooms.find((room) => room.code === roomCode);
        if (target) {
          target.guests = [
            ...target.guests,
            { orderId: guest.orderId, personId: guest.personId }
          ];
        }
      }
      return { ...current, rooms };
    });
  };

  const save = async () => {
    if (!departureId) return;
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const result = await api<
        Pick<RoomingData, "version" | "rooms" | "hotelAssignmentId">
      >(`/admin/operations/rooming/${encodeURIComponent(departureId)}`, {
        method: "PUT",
        body: JSON.stringify({
          version: rooming.version,
          hotelAssignmentId: rooming.hotelAssignmentId,
          rooms: rooming.rooms
        })
      });
      if (result.data) {
        setRooming((current) => ({
          ...current,
          ...result.data,
          guests: current.guests
        }));
      }
      setNotice("Đã lưu danh sách chia phòng.");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Không lưu được danh sách phòng."
      );
    } finally {
      setSaving(false);
    }
  };

  const knownGuestKeys = new Set(rooming.guests.map(guestKey));
  const staleGuests = rooming.rooms.flatMap((room, roomIndex) =>
    room.guests
      .filter((guest) => !knownGuestKeys.has(guestKey(guest)))
      .map((guest) => ({ roomIndex, guest, roomCode: room.code }))
  );
  const roomForGuest = new Map<string, string>();
  for (const room of rooming.rooms) {
    for (const guest of room.guests) {
      roomForGuest.set(guestKey(guest), room.code);
    }
  }
  const unassignedCount = rooming.guests.filter(
    (guest) => !roomForGuest.has(guestKey(guest))
  ).length;
  const departure = departures.find((row) => row.departureId === departureId);

  return (
    <section className="panel workflow-panel">
      <h2>Chia phòng lưu trú</h2>
      <p>
        Chọn lịch khởi hành, liên kết khách sạn đã phân công và xếp từng khách
        vào phòng.
      </p>
      <label>
        Lịch khởi hành
        <select
          value={departureId}
          onChange={(event) => setDepartureId(event.target.value)}
        >
          <option value="">Chọn lịch khởi hành</option>
          {departures.map((item) => (
            <option
              key={item.departureId}
              value={item.departureId}
            >
              {item.tourName || "Tour"} · {dateLabel(item.departureDate)} ·{" "}
              {item.travelerCount} khách
            </option>
          ))}
        </select>
      </label>

      {loading && <p>Đang tải dữ liệu…</p>}
      {error && (
        <p
          className="error"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="success"
          role="status"
        >
          {notice}
        </p>
      )}
      {!loading && !departures.length && (
        <p>Chưa có đơn hàng gắn với lịch khởi hành.</p>
      )}

      {departure && !loading && (
        <>
          <p>
            <strong>{departure.tourName || "Tour"}</strong> ·{" "}
            {dateLabel(departure.departureDate)} · {departure.orderCount} đơn ·{" "}
            {rooming.guests.length} khách trong danh sách
          </p>
          <label>
            Đơn vị lưu trú
            <select
              value={rooming.hotelAssignmentId}
              onChange={(event) =>
                setRooming((current) => ({
                  ...current,
                  hotelAssignmentId: event.target.value
                }))
              }
            >
              <option value="">Chưa liên kết khách sạn</option>
              {rooming.hotels.map((hotel) => (
                <option
                  key={hotel.id}
                  value={hotel.id}
                >
                  {hotel.hotelName} · {hotel.service}
                </option>
              ))}
            </select>
          </label>

          <h3>Phòng ({rooming.rooms.length})</h3>
          {rooming.rooms.map((room, index) => (
            <article
              className="panel"
              key={`${room.code}-${index}`}
            >
              <div className="phone-order-grid">
                <label>
                  Mã phòng
                  <input
                    value={room.code}
                    onChange={(event) =>
                      updateRoom(index, { code: event.target.value })
                    }
                  />
                </label>
                <label>
                  Loại phòng
                  <select
                    value={room.roomType}
                    onChange={(event) =>
                      updateRoom(index, {
                        roomType: event.target.value as RoomType
                      })
                    }
                  >
                    {Object.entries(roomTypeLabels).map(([value, label]) => (
                      <option
                        key={value}
                        value={value}
                      >
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Sức chứa
                  <input
                    type="number"
                    min="1"
                    max="8"
                    value={room.capacity}
                    onChange={(event) =>
                      updateRoom(index, {
                        capacity: Number(event.target.value)
                      })
                    }
                  />
                </label>
                <label>
                  Ghi chú nội bộ
                  <input
                    value={room.notes || ""}
                    onChange={(event) =>
                      updateRoom(index, { notes: event.target.value })
                    }
                  />
                </label>
              </div>
              <p>
                {room.guests.length}/{room.capacity} khách
              </p>
              {room.guests.map((ref) => {
                const guest = rooming.guests.find(
                  (item) => guestKey(item) === guestKey(ref)
                );
                return (
                  <p key={guestKey(ref)}>
                    {guest
                      ? `${guest.name} · ${guest.orderCode}`
                      : "Khách không còn trong đoàn"}
                    <button
                      type="button"
                      onClick={() =>
                        updateRoom(index, {
                          guests: room.guests.filter(
                            (item) => guestKey(item) !== guestKey(ref)
                          )
                        })
                      }
                    >
                      Gỡ khỏi phòng
                    </button>
                  </p>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  setRooming((current) => ({
                    ...current,
                    rooms: current.rooms.filter(
                      (_, roomIndex) => roomIndex !== index
                    )
                  }))
                }
              >
                Xóa phòng
              </button>
            </article>
          ))}
          <button
            type="button"
            onClick={() =>
              setRooming((current) => ({
                ...current,
                rooms: [
                  ...current.rooms,
                  {
                    code: String(current.rooms.length + 1).padStart(3, "0"),
                    roomType: "twin",
                    capacity: 2,
                    notes: "",
                    guests: []
                  }
                ]
              }))
            }
          >
            Thêm phòng
          </button>

          <h3>Hành khách ({rooming.guests.length})</h3>
          <p>Chưa xếp phòng: {unassignedCount}</p>
          {rooming.guests.map((guest) => (
            <div
              className="phone-order-grid"
              key={guestKey(guest)}
            >
              <span>
                {guest.name} · {guest.orderCode} ·{" "}
                {guest.type === "children"
                  ? "Trẻ em"
                  : guest.type === "baby"
                    ? "Em bé"
                    : "Người lớn"}
              </span>
              <label>
                Phòng
                <select
                  value={roomForGuest.get(guestKey(guest)) || ""}
                  onChange={(event) => moveGuest(guest, event.target.value)}
                >
                  <option value="">Chưa xếp</option>
                  {rooming.rooms.map((room, index) => (
                    <option
                      key={`${room.code}-${index}`}
                      value={room.code}
                    >
                      {room.code} · {room.guests.length}/{room.capacity}
                    </option>
                  ))}
                </select>
              </label>
              <span>
                Điểm đón: {guest.pickup || "Chưa có"} · Người đặt:{" "}
                {guest.bookerName}
              </span>
            </div>
          ))}
          {staleGuests.length > 0 && (
            <p className="error">
              Có {staleGuests.length} khách cũ đang được giữ tham chiếu trong
              phòng. Gỡ khách đó khỏi phòng trước khi lưu.
            </p>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? "Đang lưu…" : "Lưu danh sách phòng"}
          </button>
        </>
      )}
    </section>
  );
}
Done in 2.66s.

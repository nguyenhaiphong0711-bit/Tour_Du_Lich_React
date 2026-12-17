"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { CartItem, Tour } from "@/types/api";

export const readCart = (): CartItem[] => {
  try {
    const data: unknown = JSON.parse(localStorage.getItem("tour-cart") || "[]");
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
};

export default function BookingForm({ tour }: { tour: Tour }) {
  const [message, setMessage] = useState("");
  const router = useRouter();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const item: CartItem = {
      tourId: tour.id, locationFrom: String(form.get("locationFrom")), checked: true,
      quantityAdult: Number(form.get("quantityAdult")), quantityChildren: Number(form.get("quantityChildren")), quantityBaby: Number(form.get("quantityBaby"))
    };
    if(item.quantityAdult + item.quantityChildren + item.quantityBaby < 1) {
      setMessage("Vui lòng chọn ít nhất một hành khách.");
      return;
    }
    const cart = readCart().filter(record => record.tourId !== item.tourId || record.locationFrom !== item.locationFrom);
    localStorage.setItem("tour-cart", JSON.stringify([...cart, item]));
    router.push("/cart");
  };
  if(!tour.canBook) {
    return <div className="panel">Tour chưa mở đặt chỗ. Bạn vẫn có thể xem thông tin hành trình.</div>;
  }
  return <form className="panel stack" onSubmit={submit}><h2>Đặt hành trình</h2>
    <label>Điểm khởi hành<select name="locationFrom" required>{tour.cityList?.map(city => <option key={city.id} value={city.id}>{city.name}</option>)}</select></label>
    <label>Người lớn<input name="quantityAdult" type="number" min="0" max={tour.stockAdult} defaultValue={tour.stockAdult > 0 ? 1 : 0} required /></label>
    <label>Trẻ em<input name="quantityChildren" type="number" min="0" max={tour.stockChildren} defaultValue="0" required /></label>
    <label>Em bé<input name="quantityBaby" type="number" min="0" max={tour.stockBaby} defaultValue="0" required /></label>
    {message && <p className="error" role="alert">{message}</p>}<button>Thêm vào giỏ hàng</button>
    <p className="muted">Giá và số chỗ được kiểm tra lại khi xác nhận đặt tour.</p>
  </form>;
}

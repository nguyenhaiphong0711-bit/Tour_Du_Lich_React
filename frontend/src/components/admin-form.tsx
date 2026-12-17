"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { PageData } from "@/types/api";
import { fieldsFor, type Field } from "@/lib/admin-config";
import { api } from "@/lib/api-client";
import ImageField from "./image-field";
import RichTextEditor from "./rich-text-editor";
import ImageManager, { type GalleryImage } from "./image-manager";
import ScheduleEditor, { type ScheduleEntry } from "./schedule-editor";

type RecordData = Record<string, unknown>;
const flatten = (items: RecordData[], prefix = ""): { value: string; label: string }[] => {
  const result: { value: string; label: string }[] = [];
  for(const item of items) {
    result.push({ value: String(item.value ?? item.id ?? item._id ?? ""), label: prefix + String(item.label ?? item.name ?? "") });
    if(Array.isArray(item.children)) {
      result.push(...flatten(item.children, prefix + "— "));
    }
  }
  return result;
};
export default function AdminForm({ path, data, refresh }: { path: string; data: PageData; refresh: (message?: string) => void }) {
  const router = useRouter();
  const fields = fieldsFor(path).filter(field => !(path.startsWith("tour/") && field.name === "images"));
  const record = (data.tourDetail || data.categoryDetail || data.orderDetail || data.accountDetail || data.roleDetail || data.record || data.account || {}) as RecordData;
  const [schedules, setSchedules] = useState<ScheduleEntry[]>(() => ((record.schedules || []) as { title: string; description: string }[])
    .map((item, index) => ({ ...item, id: `schedule-${index}` })));
  const [images, setImages] = useState<GalleryImage[]>(() => ((record.images || []) as string[])
    .map((url, index) => ({ id: `image-${index}`, url })));
  const [richValues, setRichValues] = useState<Record<string, string>>(() => ({
    information: String(record.information || ""), description: String(record.description || "")
  }));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isTour = path.startsWith("tour/");
  const isRole = path.includes("role/");
  const isOrder = path.startsWith("order/");
  const onlinePayment = ["vnpay", "zalopay"].includes(String(record.paymentMethod));
  const lockedPaymentStatus = isOrder && (onlinePayment || record.paymentStatus === "paid");
  const readOnly = path.startsWith("order/") && !data.permissions?.includes("order-edit");
  const optionsFor = (field: Field) => {
    const options = field.options || flatten((data[field.source || ""] || []) as RecordData[]);
    if(isOrder && field.name === "status" && record.status === "cancel") {
      return options.filter(item => item.value === "cancel");
    }
    if(isOrder && field.name === "paymentMethod" && record.paymentMethod === "momo") {
      return [...options, { value: "momo", label: "MoMo (đơn cũ)" }];
    }
    return options;
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if(readOnly || busy) {
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    if(path === "profile/change-password" && form.get("password") !== form.get("confirmPassword")) {
      setError("Mật khẩu xác nhận chưa khớp.");
      setBusy(false);
      return;
    }
    form.delete("confirmPassword");
    for(const field of fields.filter(item => item.type === "file")) {
      if(!field.multiple) {
        const file = form.get(field.name);
        if(file instanceof File && !file.size) {
          form.delete(field.name);
        }
      } else {
        const files = form.getAll(field.name).filter(file => file instanceof File && file.size);
        form.delete(field.name);
        for(const file of files) {
          form.append(field.name, file);
        }
      }
    }
    if(isTour) {
      const locations = form.getAll("locations");
      form.set("locations", JSON.stringify(locations));
      form.set("schedules", JSON.stringify(schedules.map(item => ({ title: item.title, description: item.description }))));
      if(record.updatedAt) {
        form.set("updatedAt", String(record.updatedAt));
      }
      const imageOrder: (string | number)[] = [];
      let uploadIndex = 0;
      for(const image of images) {
        if(image.file) {
          form.append("images", image.file);
          imageOrder.push(uploadIndex);
          uploadIndex++;
        } else {
          imageOrder.push(image.url);
        }
      }
      if(path.includes("/edit/")) {
        form.set("imageOrder", JSON.stringify(imageOrder));
      }
    }
    if(isOrder) {
      form.set("paymentMethod", String(record.paymentMethod));
      if(lockedPaymentStatus) {
        form.set("paymentStatus", String(record.paymentStatus));
      }
    }
    let body: BodyInit = form;
    if(isRole || path.startsWith("order/") || path === "profile/change-password") {
      const value: RecordData = Object.fromEntries(form);
      if(isRole) {
        value.permissions = form.getAll("permissions");
      }
      body = JSON.stringify(value);
    }
    try {
      const result = await api(`/admin/${path}`, { method: path.endsWith("create") ? "POST" : "PATCH", body });
      if(path === "profile/change-password") {
        router.replace("/admin/account/login?changed=1");
        return;
      }
      setMessage(result.message || "Đã lưu thay đổi.");
      refresh(result.message || "Đã lưu thay đổi.");
    } catch(error) {
      setError(error instanceof Error ? error.message : "Không thể lưu dữ liệu.");
    } finally {
      setBusy(false);
    }
  };
  return <form className="panel stack" onSubmit={submit}><fieldset disabled={readOnly || busy} style={{ border: 0, padding: 0, minWidth: 0 }}><div className="form-grid">{fields.map(field => {
    let value = record[field.name];
    if(field.type === "date") {
      value = value ? String(value).slice(0, 10) : "";
    }
    if(field.type === "checks") {
      const selected = Array.isArray(value) ? value : [];
      return <fieldset className="full" key={field.name}><legend>{field.label}</legend>{optionsFor(field).map(option => <label className="row" key={option.value}><input type="checkbox" name={field.name} value={option.value} defaultChecked={selected.includes(option.value)} />{option.label}</label>)}</fieldset>;
    }
    if(field.type === "textarea" && ((isTour && field.name === "information") || (path.startsWith("category/") && field.name === "description"))) {
      return <RichTextEditor disabled={busy || readOnly} key={field.name} label={field.label.replace(" (hỗ trợ HTML)", "")} name={field.name}
        value={richValues[field.name] || ""} onChange={html => setRichValues(values => ({ ...values, [field.name]: html }))} />;
    }
    if(field.type === "file") {
      return <ImageField key={field.name} name={field.name} label={field.label} value={typeof value === "string" ? value : ""} branding={path === "setting/branding"} />;
    }
    return <label key={field.name} className={field.type === "textarea" ? "full" : ""}>{field.label}
      {field.type === "select" ? <select aria-label={field.label} disabled={isOrder && (field.name === "paymentMethod" || (field.name === "paymentStatus" && lockedPaymentStatus))} name={field.name} defaultValue={String(value ?? (field.name === "status" ? "inactive" : ""))} required={field.required}><option value="">Chọn…</option>{optionsFor(field).map(option => <option value={option.value} key={option.value}>{option.label}</option>)}</select> :
        field.type === "textarea" ? <textarea name={field.name} defaultValue={String(value || "")} /> :
            <input readOnly={field.readOnly} name={field.name} type={field.type || "text"} defaultValue={field.type === "password" ? "" : String(value ?? "")} required={field.required} min={field.type === "number" ? 0 : undefined} autoComplete={field.type === "password" ? "new-password" : undefined} />}
    </label>;
  })}</div>
    {isTour && <ImageManager disabled={busy || readOnly} images={images} onChange={setImages} />}
    {isTour && <ScheduleEditor disabled={busy || readOnly} schedules={schedules} onChange={setSchedules} />}
    {isOrder && onlinePayment && <p className="muted">Trạng thái thanh toán trực tuyến được cập nhật từ cổng thanh toán. Không chỉnh thủ công tại đây.</p>}
    {error && <p role="alert" className="error">{error}</p>}{message && <p role="status" className="success">{message}</p>}{!readOnly && <button disabled={busy}>{busy ? "Đang lưu…" : "Lưu thông tin"}</button>}</fieldset>
  </form>;
}

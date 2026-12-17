"use client";
import { useState, type FormEvent } from "react";
import type { PageData } from "@/types/api";
import { fieldsFor, type Field } from "@/lib/admin-config";
import { api } from "@/lib/api-client";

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
export default function AdminForm({ path, data, refresh }: { path: string; data: PageData; refresh: () => void }) {
  const fields = fieldsFor(path);
  const record = (data.tourDetail || data.categoryDetail || data.orderDetail || data.accountDetail || data.roleDetail || data.record || data.account || {}) as RecordData;
  const [schedules, setSchedules] = useState((record.schedules || []) as { title: string; description: string }[]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isTour = path.startsWith("tour/");
  const isRole = path.includes("role/");
  const readOnly = path.startsWith("order/") && !data.permissions?.includes("order-edit");
  const optionsFor = (field: Field) => field.options || flatten((data[field.source || ""] || []) as RecordData[]);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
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
      form.set("schedules", JSON.stringify(schedules));
      if(record.updatedAt) {
        form.set("updatedAt", String(record.updatedAt));
      }
      if(path.includes("/edit/")) {
        const removed = form.getAll("removeImages");
        form.delete("removeImages");
        const kept = ((record.images || []) as string[]).filter(image => !removed.includes(image));
        const uploaded = form.getAll("images").map((_, index) => index);
        form.set("imageOrder", JSON.stringify([...kept, ...uploaded]));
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
      setMessage(result.message || "Đã lưu thay đổi.");
      refresh();
    } catch(error) {
      setError(error instanceof Error ? error.message : "Không thể lưu dữ liệu.");
    } finally {
      setBusy(false);
    }
  };
  return <form className="panel stack" onSubmit={submit}><fieldset disabled={readOnly} style={{ border: 0, padding: 0, minWidth: 0 }}><div className="form-grid">{fields.map(field => {
    let value = record[field.name];
    if(field.type === "date") {
      value = value ? String(value).slice(0, 10) : "";
    }
    if(field.type === "checks") {
      const selected = Array.isArray(value) ? value : [];
      return <fieldset className="full" key={field.name}><legend>{field.label}</legend>{optionsFor(field).map(option => <label className="row" key={option.value}><input type="checkbox" name={field.name} value={option.value} defaultChecked={selected.includes(option.value)} />{option.label}</label>)}</fieldset>;
    }
    return <label key={field.name} className={field.type === "textarea" ? "full" : ""}>{field.label}
      {field.type === "select" ? <select name={field.name} defaultValue={String(value ?? (field.name === "status" ? "inactive" : ""))} required={field.required}><option value="">Chọn…</option>{optionsFor(field).map(option => <option value={option.value} key={option.value}>{option.label}</option>)}</select> :
        field.type === "textarea" ? <textarea name={field.name} defaultValue={String(value || "")} /> :
          field.type === "file" ? <><input type="file" name={field.name} accept="image/*" multiple={field.multiple} />{typeof value === "string" && value && <><img alt={field.label} src={value} style={{ maxWidth: 160, maxHeight: 100, objectFit: "contain" }} /><span><input type="checkbox" name={`clear${field.name[0].toUpperCase()}${field.name.slice(1)}`} value="true" /> Gỡ ảnh hiện tại</span></>}</> :
            <input name={field.name} type={field.type || "text"} defaultValue={field.type === "password" ? "" : String(value ?? "")} required={field.required} min={field.type === "number" ? 0 : undefined} autoComplete={field.type === "password" ? "new-password" : undefined} />}
    </label>;
  })}</div>
    {isTour && Array.isArray(record.images) && <div className="row">{record.images.map((image, index) => <label key={index}><img src={String(image)} alt={`Ảnh ${index + 1}`} style={{ width: 100, height: 70, objectFit: "cover" }} /><span><input type="checkbox" name="removeImages" value={String(image)} /> Bỏ ảnh</span></label>)}</div>}
    {isTour && <section><h2>Lịch trình</h2>{schedules.map((schedule, index) => <div className="panel stack" key={index}>
      <label>Tiêu đề ngày<input value={schedule.title} onChange={event => setSchedules(schedules.map((item, i) => i === index ? { ...item, title: event.target.value } : item))} /></label>
      <label>Nội dung (hỗ trợ HTML)<textarea value={schedule.description} onChange={event => setSchedules(schedules.map((item, i) => i === index ? { ...item, description: event.target.value } : item))} /></label>
      <button type="button" className="secondary" onClick={() => setSchedules(schedules.filter((_, i) => i !== index))}>Bỏ ngày này</button></div>)}
      <button type="button" className="secondary" onClick={() => setSchedules([...schedules, { title: "", description: "" }])}>Thêm ngày</button></section>}
    {error && <p role="alert" className="error">{error}</p>}{message && <p role="status" className="success">{message}</p>}{!readOnly && <button disabled={busy}>{busy ? "Đang lưu…" : "Lưu thông tin"}</button>}</fieldset>
  </form>;
}

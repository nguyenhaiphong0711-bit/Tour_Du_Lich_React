"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { PageData } from "@/types/api";
import { fieldsFor, type Field } from "@/lib/admin-config";
import { api } from "@/lib/api-client";
import ImageField from "./image-field";
import RichTextEditor, { readRichTextEditors } from "./rich-text-editor";
import ImageManager, { type GalleryImage } from "./image-manager";
import ScheduleEditor, { type ScheduleEntry } from "./schedule-editor";

type RecordData = Record<string, unknown>;
const flatten = (
  items: RecordData[],
  prefix = ""
): { value: string; label: string }[] => {
  const result: { value: string; label: string }[] = [];
  for (const item of items) {
    result.push({
      value: String(item.value ?? item.id ?? item._id ?? ""),
      label: prefix + String(item.label ?? item.name ?? "")
    });
    if (Array.isArray(item.children)) {
      result.push(...flatten(item.children, prefix + "— "));
    }
  }
  return result;
};
export default function AdminForm({
  path,
  data,
  refresh
}: {
  path: string;
  data: PageData;
  refresh: (message?: string) => void;
}) {
  const router = useRouter();
  const fields = fieldsFor(path).filter(
    (field) => !(path.startsWith("tour/") && field.name === "images")
  );
  const record = (data.tourDetail ||
    data.categoryDetail ||
    data.orderDetail ||
    data.accountDetail ||
    data.roleDetail ||
    data.record ||
    data.account ||
    {}) as RecordData;
  const [schedules, setSchedules] = useState<ScheduleEntry[]>(() =>
    ((record.schedules || []) as { title: string; description: string }[]).map(
      (item, index) => ({ ...item, id: `schedule-${index}` })
    )
  );
  const [images, setImages] = useState<GalleryImage[]>(() =>
    ((record.images || []) as string[]).map((url, index) => ({
      id: `image-${index}`,
      url
    }))
  );
  const [richValues, setRichValues] = useState<Record<string, string>>(() => ({
    information: String(record.information || ""),
    description: String(record.description || "")
  }));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isTour = path.startsWith("tour/");
  const isRole = path.includes("role/");
  const isOrder = path.startsWith("order/") || path.startsWith("phone-order/");
  const onlinePayment = ["vnpay", "zalopay"].includes(
    String(record.paymentMethod)
  );
  const lockedPaymentStatus =
    isOrder && (onlinePayment || record.paymentStatus === "paid");
  const readOnly =
    (path.startsWith("order/") && !data.permissions?.includes("order-edit")) ||
    (path.startsWith("phone-order/") &&
      !data.permissions?.some((permission) =>
        ["phone-order-manage", "setting-manage"].includes(permission)
      ));
  const optionsFor = (field: Field) => {
    const options =
      field.options ||
      flatten((data[field.source || ""] || []) as RecordData[]);
    if (isOrder && field.name === "status" && record.status === "cancel") {
      return options.filter((item) => item.value === "cancel");
    }
    if (
      isOrder &&
      field.name === "paymentMethod" &&
      record.paymentMethod === "momo"
    ) {
      return [...options, { value: "momo", label: "MoMo (đơn cũ)" }];
    }
    return options;
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (readOnly || busy) {
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    const element = event.currentTarget;
    const form = new FormData(element);
    for (const name of Array.from(form.keys())) {
      if (name.startsWith("schedule:")) {
        form.delete(name);
      }
    }
    let editorContent: Record<string, string>;
    try {
      editorContent = await readRichTextEditors(element);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Không thể tải ảnh trong nội dung."
      );
      setBusy(false);
      return;
    }
    for (const [name, html] of Object.entries(editorContent)) {
      if (!name.startsWith("schedule:")) {
        form.set(name, html);
      }
    }
    if (
      path === "profile/change-password" &&
      form.get("password") !== form.get("confirmPassword")
    ) {
      setError("Mật khẩu xác nhận chưa khớp.");
      setBusy(false);
      return;
    }
    form.delete("confirmPassword");
    for (const field of fields.filter((item) => item.type === "file")) {
      if (!field.multiple) {
        const file = form.get(field.name);
        if (file instanceof File && !file.size) {
          form.delete(field.name);
        }
      } else {
        const files = form
          .getAll(field.name)
          .filter((file) => file instanceof File && file.size);
        form.delete(field.name);
        for (const file of files) {
          form.append(field.name, file);
        }
      }
    }
    if (isTour) {
      const locations = form.getAll("locations");
      form.set("locations", JSON.stringify(locations));
      form.set(
        "schedules",
        JSON.stringify(
          schedules.map((item) => ({
            title: item.title,
            description:
              editorContent[`schedule:${item.id}`] ?? item.description
          }))
        )
      );
      if (record.updatedAt) {
        form.set("updatedAt", String(record.updatedAt));
      }
      const imageOrder: (string | number)[] = [];
      let uploadIndex = 0;
      for (const image of images) {
        if (image.file) {
          form.append("images", image.file);
          imageOrder.push(uploadIndex);
          uploadIndex++;
        } else {
          imageOrder.push(image.url);
        }
      }
      if (path.includes("/edit/")) {
        form.set("imageOrder", JSON.stringify(imageOrder));
      }
    }
    if (isOrder) {
      form.set("paymentMethod", String(record.paymentMethod));
      if (lockedPaymentStatus) {
        form.set("paymentStatus", String(record.paymentStatus));
      }
    }
    let body: BodyInit = form;
    if (isRole || isOrder || path === "profile/change-password") {
      const value: RecordData = Object.fromEntries(form);
      if (isRole) {
        value.permissions = form.getAll("permissions");
      }
      body = JSON.stringify(value);
    }
    try {
      const result = await api(`/admin/${path}`, {
        method: path.endsWith("create") ? "POST" : "PATCH",
        body
      });
      if (path === "profile/change-password") {
        router.replace("/admin/account/login?changed=1");
        return;
      }
      setMessage(result.message || "Đã lưu thay đổi.");
      refresh(result.message || "Đã lưu thay đổi.");
      if (path === "setting/branding" || path === "setting/website-info") {
        router.refresh();
      }
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Không thể lưu dữ liệu."
      );
    } finally {
      setBusy(false);
    }
  };
  const renderField = (field: Field) => {
    let value = record[field.name];
    if (field.type === "date") {
      value = value ? String(value).slice(0, 10) : "";
    }
    if (field.type === "checks") {
      const selected = Array.isArray(value) ? value : [];
      return (
        <fieldset
          className="inner-group inner-two-col plain-fieldset"
          key={field.name}
        >
          <legend className="inner-label">{field.label}</legend>
          <div className="inner-checkbox-list">
            {optionsFor(field).map((option) => (
              <label
                className="row"
                key={option.value}
              >
                <input
                  type="checkbox"
                  name={field.name}
                  value={option.value}
                  defaultChecked={selected.includes(option.value)}
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
      );
    }
    if (
      field.type === "textarea" &&
      ((isTour && field.name === "information") ||
        (path.startsWith("category/") && field.name === "description"))
    ) {
      return (
        <RichTextEditor
          disabled={busy || readOnly}
          key={field.name}
          label={field.label.replace(" (hỗ trợ HTML)", "")}
          name={field.name}
          value={richValues[field.name] || ""}
          onChange={(html) =>
            setRichValues((values) => ({ ...values, [field.name]: html }))
          }
        />
      );
    }
    if (field.type === "file") {
      return (
        <ImageField
          key={field.name}
          name={field.name}
          label={field.label}
          value={typeof value === "string" ? value : ""}
          branding={path === "setting/branding"}
          fullWidth={
            path === "profile/edit" || path.startsWith("setting/account-admin")
          }
        />
      );
    }
    return (
      <div
        key={field.name}
        className={`inner-group${field.type === "textarea" ? " inner-two-col" : ""}`}
      >
        <label
          className="inner-label"
          htmlFor={field.name}
        >
          {field.label}
        </label>
        {field.type === "select" ? (
          <select
            id={field.name}
            aria-label={field.label}
            disabled={
              isOrder &&
              (field.name === "paymentMethod" ||
                (field.name === "paymentStatus" && lockedPaymentStatus))
            }
            name={field.name}
            defaultValue={String(
              value ?? (field.name === "status" ? "inactive" : "")
            )}
            required={field.required}
          >
            <option value="">Chọn…</option>
            {optionsFor(field).map((option) => (
              <option
                value={option.value}
                key={option.value}
              >
                {option.label}
              </option>
            ))}
          </select>
        ) : field.type === "textarea" ? (
          <textarea
            id={field.name}
            name={field.name}
            defaultValue={String(value || "")}
          />
        ) : (
          <input
            id={field.name}
            readOnly={field.readOnly}
            name={field.name}
            type={field.type || "text"}
            defaultValue={field.type === "password" ? "" : String(value ?? "")}
            required={field.required}
            min={field.type === "number" ? 0 : undefined}
            autoComplete={
              field.type === "password" ? "new-password" : undefined
            }
          />
        )}
      </div>
    );
  };
  const feedback = (
    <>
      {error && (
        <p
          role="alert"
          className="error"
        >
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="success"
        >
          {message}
        </p>
      )}
    </>
  );
  const submitButton = (
    <div className="inner-button form-actions">
      {!readOnly && (
        <button
          aria-label="Lưu thông tin"
          disabled={busy}
        >
          {busy
            ? "Đang lưu…"
            : path.endsWith("create")
              ? "Tạo mới"
              : "Cập nhật"}
        </button>
      )}
    </div>
  );
  if (isTour) {
    const section = (
      number: string,
      title: string,
      description: string,
      content: React.ReactNode
    ) => (
      <section className="form-section">
        <div className="form-section-heading">
          <span className="form-section-number">{number}</span>
          <div>
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
        </div>
        {content}
      </section>
    );
    const selectFields = (names: string[]) =>
      names
        .map((name) => fields.find((field) => field.name === name))
        .filter((field): field is Field => !!field)
        .map(renderField);
    return (
      <form
        className="tour-form"
        onSubmit={submit}
      >
        <fieldset
          className="plain-fieldset"
          disabled={busy}
        >
          <div className="form-layout">
            <div className="form-main">
              {section(
                "01",
                "Thông tin hành trình",
                "Những thông tin giúp khách hàng tìm đúng chuyến đi.",
                <div className="form-fields">
                  {selectFields([
                    "name",
                    "category",
                    "departureDate",
                    "time",
                    "vehicle",
                    "locations"
                  ])}
                </div>
              )}
              {section(
                "02",
                "Giá bán và số chỗ",
                "Giá theo từng hành khách, đơn vị Việt Nam đồng.",
                <>
                  <div className="price-fields">
                    {selectFields([
                      "priceAdult",
                      "priceChildren",
                      "priceBaby",
                      "priceNewAdult",
                      "priceNewChildren",
                      "priceNewBaby",
                      "stockAdult",
                      "stockChildren",
                      "stockBaby"
                    ])}
                  </div>
                  <p className="field-hint">
                    Để trống giá bán để dùng giá gốc. Giá bán phải nhỏ hơn hoặc
                    bằng giá gốc.
                  </p>
                </>
              )}
              {section(
                "03",
                "Hình ảnh",
                "Ảnh rõ nét giúp hành trình thu hút hơn.",
                <div className="form-fields">
                  {selectFields(["avatar"])}
                  <ImageManager
                    disabled={busy}
                    images={images}
                    onChange={setImages}
                  />
                </div>
              )}
              {section(
                "04",
                "Giới thiệu tour",
                "Điểm nổi bật, dịch vụ và thông tin cần biết.",
                <>{selectFields(["information"])}</>
              )}
              {section(
                "05",
                "Lịch trình chi tiết",
                "Chia hành trình theo ngày và kéo thả để sắp xếp.",
                <ScheduleEditor
                  disabled={busy}
                  schedules={schedules}
                  onChange={setSchedules}
                />
              )}
            </div>
            <aside className="form-aside">
              <div className="publish-card">
                <h2>Thiết lập hiển thị</h2>
                {selectFields(["status", "position"])}
                <p className="publish-note">
                  Tour chỉ hiển thị cho khách khi danh mục và các danh mục cha
                  cùng hoạt động.
                </p>
                {feedback}
                {submitButton}
                <div className="inner-back">
                  <a href="/admin/tour/list">Quay lại danh sách</a>
                </div>
              </div>
              <div className="publish-tip">
                <strong>Trước khi mở bán</strong>Kiểm tra giá, ngày khởi hành và
                số chỗ còn lại để khách đặt tour thuận lợi.
              </div>
            </aside>
          </div>
        </fieldset>
      </form>
    );
  }
  return (
    <section
      className={`section-8${path === "setting/branding" ? " branding-settings" : ""}`}
    >
      <form onSubmit={submit}>
        <fieldset
          disabled={readOnly || busy}
          className="plain-fieldset original-form-grid"
        >
          {fields.map(renderField)}
          {isOrder && onlinePayment && (
            <p className="field-hint inner-two-col">
              Trạng thái thanh toán trực tuyến được cập nhật từ cổng thanh toán.
              Không chỉnh thủ công tại đây.
            </p>
          )}
          {(error || message) && (
            <div className="inner-two-col">{feedback}</div>
          )}
          {submitButton}
        </fieldset>
      </form>
      <div className="inner-back">
        <a
          href={
            path.startsWith("profile/")
              ? "/admin/profile/change-password"
              : path.startsWith("setting/")
                ? "/admin/setting/list"
                : `/admin/${path.split("/")[0]}/list`
          }
        >
          {path === "profile/edit" ? "Đổi mật khẩu" : "Quay lại danh sách"}
        </a>
      </div>
    </section>
  );
}

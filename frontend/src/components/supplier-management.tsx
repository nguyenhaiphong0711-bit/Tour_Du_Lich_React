"use client";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api-client";
import { money } from "./tours";

type Partner = { id: string; name: string; type: string; status: string };
type SupplierService = {
  id: string;
  partnerId: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  unitPrice: number;
  capacity: number;
  validFrom: string;
  validUntil: string;
  cancellationPolicy: string;
  notes: string;
  status: string;
};
type PartnerContract = {
  id: string;
  partnerId: string;
  contractNo: string;
  title: string;
  signedAt: string | null;
  validFrom: string;
  validUntil: string;
  paymentTerms: string;
  cancellationTerms: string;
  notes: string;
  status: string;
};
type Props = {
  partners: Partner[];
  services: SupplierService[];
  contracts: PartnerContract[];
};
type ServiceForm = Omit<SupplierService, "id">;
type ContractForm = Omit<PartnerContract, "id">;

const dateValue = (value: string | null | undefined) =>
  value ? value.slice(0, 10) : "";
const today = () => new Date().toISOString().slice(0, 10);
const nextYear = () => {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 1);
  return date.toISOString().slice(0, 10);
};
const blankService = (): ServiceForm => ({
  partnerId: "",
  code: "",
  name: "",
  category: "hotel",
  unit: "room-night",
  unitPrice: 0,
  capacity: 0,
  validFrom: today(),
  validUntil: nextYear(),
  cancellationPolicy: "",
  notes: "",
  status: "active"
});
const blankContract = (): ContractForm => ({
  partnerId: "",
  contractNo: "",
  title: "",
  signedAt: "",
  validFrom: today(),
  validUntil: nextYear(),
  paymentTerms: "",
  cancellationTerms: "",
  notes: "",
  status: "draft"
});
const categoryNames: Record<string, string> = {
  hotel: "Khách sạn",
  vehicle: "Xe",
  restaurant: "Nhà hàng",
  guide: "Hướng dẫn viên",
  ticket: "Vé tham quan",
  insurance: "Bảo hiểm",
  other: "Dịch vụ khác"
};
const unitNames: Record<string, string> = {
  person: "người",
  "room-night": "phòng/đêm",
  "vehicle-day": "xe/ngày",
  meal: "suất ăn",
  ticket: "vé",
  package: "gói"
};
const dateRange = (start: string, end: string) =>
  `${dateValue(start)} – ${dateValue(end)}`;

export default function SupplierManagement({
  partners,
  services,
  contracts
}: Props) {
  const [tab, setTab] = useState<"services" | "contracts">("services");
  const [serviceItems, setServiceItems] = useState(services);
  const [contractItems, setContractItems] = useState(contracts);
  const [service, setService] = useState<ServiceForm>(blankService());
  const [contract, setContract] = useState<ContractForm>(blankContract());
  const [editing, setEditing] = useState("");
  const [query, setQuery] = useState("");
  const [partnerFilter, setPartnerFilter] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const partnerName = (id: string) =>
    partners.find((item) => item.id === id)?.name || "Nhà cung cấp đã lưu trữ";
  const reload = async () => {
    const result = await api<Props & { partners: Partner[] }>(
      "/admin/business/list"
    );
    if (result.data) {
      setServiceItems(result.data.services || []);
      setContractItems(result.data.contracts || []);
    }
  };
  const submit = async (event: FormEvent, resource: string, body: unknown) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(
        "/admin/business/" + resource + (editing ? "/" + editing : ""),
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(body)
        }
      );
      await reload();
      setEditing("");
      setService(blankService());
      setContract(blankContract());
      setNotice("Đã lưu thông tin nhà cung cấp.");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Không lưu được dữ liệu."
      );
    } finally {
      setBusy(false);
    }
  };
  const remove = async (resource: string, id: string) => {
    if (
      !window.confirm("Xóa mềm bản ghi này? Dữ liệu đã phát sinh vẫn được giữ.")
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/admin/business/" + resource + "/" + id, { method: "DELETE" });
      await reload();
      setEditing("");
      setService(blankService());
      setContract(blankContract());
      setNotice("Đã lưu trữ bản ghi.");
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? removeError.message
          : "Không xóa được bản ghi."
      );
    } finally {
      setBusy(false);
    }
  };
  const chooseService = (item: SupplierService) => {
    setEditing(item.id);
    setService({
      ...item,
      validFrom: dateValue(item.validFrom),
      validUntil: dateValue(item.validUntil)
    });
  };
  const chooseContract = (item: PartnerContract) => {
    setEditing(item.id);
    setContract({
      ...item,
      signedAt: dateValue(item.signedAt),
      validFrom: dateValue(item.validFrom),
      validUntil: dateValue(item.validUntil)
    });
  };
  const filteredServices = serviceItems.filter((item) => {
    const matchesQuery =
      `${item.name} ${item.code} ${partnerName(item.partnerId)}`
        .toLocaleLowerCase("vi")
        .includes(query.trim().toLocaleLowerCase("vi"));
    return matchesQuery && (!partnerFilter || item.partnerId === partnerFilter);
  });
  const filteredContracts = contractItems.filter((item) => {
    const matchesQuery =
      `${item.title} ${item.contractNo} ${partnerName(item.partnerId)}`
        .toLocaleLowerCase("vi")
        .includes(query.trim().toLocaleLowerCase("vi"));
    return matchesQuery && (!partnerFilter || item.partnerId === partnerFilter);
  });
  const contractState = (item: PartnerContract) => {
    if (item.status === "terminated") return "Đã chấm dứt";
    if (item.status === "draft") return "Bản nháp";
    if (dateValue(item.validUntil) < today()) return "Đã hết hạn";
    const warningDate = new Date();
    warningDate.setDate(warningDate.getDate() + 30);
    if (new Date(item.validUntil) <= warningDate) return "Sắp hết hạn";
    return "Đang hiệu lực";
  };
  const reset = () => {
    setEditing("");
    setService(blankService());
    setContract(blankContract());
  };

  return (
    <section className="panel workflow-panel supplier-management-panel">
      <div className="receivables-heading">
        <div>
          <span className="receivables-eyebrow">HỒ SƠ ĐỐI TÁC</span>
          <h2>Dịch vụ và hợp đồng nhà cung cấp</h2>
          <p>
            Quản lý bảng giá có thời hạn, điều kiện hủy và ngày hết hạn hợp
            đồng.
          </p>
        </div>
      </div>
      <nav
        className="ops-tabs"
        aria-label="Hồ sơ nhà cung cấp"
      >
        <button
          type="button"
          className={tab === "services" ? "active" : ""}
          onClick={() => {
            setTab("services");
            reset();
          }}
        >
          Bảng giá dịch vụ ({serviceItems.length})
        </button>
        <button
          type="button"
          className={tab === "contracts" ? "active" : ""}
          onClick={() => {
            setTab("contracts");
            reset();
          }}
        >
          Hợp đồng ({contractItems.length})
        </button>
      </nav>
      {error && (
        <p
          role="alert"
          className="error"
        >
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <div className="business-form supplier-filter-form">
        <label>
          Tìm nhà cung cấp hoặc dịch vụ
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label>
          Nhà cung cấp
          <select
            value={partnerFilter}
            onChange={(event) => setPartnerFilter(event.target.value)}
          >
            <option value="">Tất cả nhà cung cấp</option>
            {partners.map((item) => (
              <option
                key={item.id}
                value={item.id}
              >
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {tab === "services" && (
        <>
          <form
            className="business-form"
            onSubmit={(event) =>
              void submit(event, "partner-services", service)
            }
          >
            <label>
              Nhà cung cấp
              <select
                required
                value={service.partnerId}
                onChange={(event) =>
                  setService({ ...service, partnerId: event.target.value })
                }
              >
                <option value="">Chọn nhà cung cấp</option>
                {partners
                  .filter((item) => item.status === "active")
                  .map((item) => (
                    <option
                      key={item.id}
                      value={item.id}
                    >
                      {item.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Mã dịch vụ
              <input
                required
                maxLength={40}
                value={service.code}
                onChange={(event) =>
                  setService({
                    ...service,
                    code: event.target.value.toUpperCase()
                  })
                }
                placeholder="KS-DN-DBL-2027"
              />
            </label>
            <label>
              Tên dịch vụ
              <input
                required
                value={service.name}
                onChange={(event) =>
                  setService({ ...service, name: event.target.value })
                }
              />
            </label>
            <label>
              Loại dịch vụ
              <select
                value={service.category}
                onChange={(event) =>
                  setService({ ...service, category: event.target.value })
                }
              >
                {Object.entries(categoryNames).map(([key, label]) => (
                  <option
                    key={key}
                    value={key}
                  >
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Đơn vị tính
              <select
                value={service.unit}
                onChange={(event) =>
                  setService({ ...service, unit: event.target.value })
                }
              >
                {Object.entries(unitNames).map(([key, label]) => (
                  <option
                    key={key}
                    value={key}
                  >
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Đơn giá (đ)
              <input
                type="number"
                min={0}
                step={1}
                required
                value={service.unitPrice}
                onChange={(event) =>
                  setService({
                    ...service,
                    unitPrice: Number(event.target.value)
                  })
                }
              />
            </label>
            <label>
              Số lượng tối đa (0 = không giới hạn)
              <input
                type="number"
                min={0}
                step={1}
                value={service.capacity}
                onChange={(event) =>
                  setService({
                    ...service,
                    capacity: Number(event.target.value)
                  })
                }
              />
            </label>
            <label>
              Hiệu lực từ
              <input
                type="date"
                required
                value={service.validFrom}
                onChange={(event) =>
                  setService({ ...service, validFrom: event.target.value })
                }
              />
            </label>
            <label>
              Hiệu lực đến
              <input
                type="date"
                required
                value={service.validUntil}
                onChange={(event) =>
                  setService({ ...service, validUntil: event.target.value })
                }
              />
            </label>
            <label>
              Điều kiện hủy
              <textarea
                maxLength={2000}
                value={service.cancellationPolicy}
                onChange={(event) =>
                  setService({
                    ...service,
                    cancellationPolicy: event.target.value
                  })
                }
              />
            </label>
            <label>
              Ghi chú nội bộ
              <textarea
                maxLength={2000}
                value={service.notes}
                onChange={(event) =>
                  setService({ ...service, notes: event.target.value })
                }
              />
            </label>
            <label>
              Trạng thái
              <select
                value={service.status}
                onChange={(event) =>
                  setService({ ...service, status: event.target.value })
                }
              >
                <option value="active">Đang áp dụng</option>
                <option value="inactive">Tạm dừng</option>
              </select>
            </label>
            <button disabled={busy}>
              {editing ? "Cập nhật bảng giá" : "Thêm bảng giá"}
            </button>
            {editing && (
              <button
                type="button"
                onClick={reset}
              >
                Hủy sửa
              </button>
            )}
          </form>
          <div className="supplier-record-list">
            {filteredServices.map((item) => (
              <article
                key={item.id}
                className="business-row supplier-record"
              >
                <div>
                  <strong>{item.name}</strong>
                  <p>
                    {partnerName(item.partnerId)} ·{" "}
                    {categoryNames[item.category]} · {money(item.unitPrice)}/
                    {unitNames[item.unit]}
                  </p>
                  <small>
                    {item.code} · {dateRange(item.validFrom, item.validUntil)} ·{" "}
                    {item.status === "active" ? "Đang áp dụng" : "Tạm dừng"}
                  </small>
                  {item.cancellationPolicy && (
                    <p>Hủy: {item.cancellationPolicy}</p>
                  )}
                </div>
                <div className="supplier-record-actions">
                  <button
                    type="button"
                    onClick={() => chooseService(item)}
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void remove("partner-services", item.id)}
                  >
                    Lưu trữ
                  </button>
                </div>
              </article>
            ))}
            {!filteredServices.length && <p>Chưa có bảng giá phù hợp.</p>}
          </div>
        </>
      )}
      {tab === "contracts" && (
        <>
          <form
            className="business-form"
            onSubmit={(event) =>
              void submit(event, "partner-contracts", contract)
            }
          >
            <label>
              Nhà cung cấp
              <select
                required
                value={contract.partnerId}
                onChange={(event) =>
                  setContract({ ...contract, partnerId: event.target.value })
                }
              >
                <option value="">Chọn nhà cung cấp</option>
                {partners.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                  >
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Số hợp đồng
              <input
                required
                maxLength={50}
                value={contract.contractNo}
                onChange={(event) =>
                  setContract({
                    ...contract,
                    contractNo: event.target.value.toUpperCase()
                  })
                }
                placeholder="HD-NCC-2027-001"
              />
            </label>
            <label>
              Tên hợp đồng
              <input
                required
                maxLength={160}
                value={contract.title}
                onChange={(event) =>
                  setContract({ ...contract, title: event.target.value })
                }
              />
            </label>
            <label>
              Ngày ký
              <input
                type="date"
                value={dateValue(contract.signedAt)}
                onChange={(event) =>
                  setContract({ ...contract, signedAt: event.target.value })
                }
              />
            </label>
            <label>
              Hiệu lực từ
              <input
                type="date"
                required
                value={dateValue(contract.validFrom)}
                onChange={(event) =>
                  setContract({ ...contract, validFrom: event.target.value })
                }
              />
            </label>
            <label>
              Hiệu lực đến
              <input
                type="date"
                required
                value={dateValue(contract.validUntil)}
                onChange={(event) =>
                  setContract({ ...contract, validUntil: event.target.value })
                }
              />
            </label>
            <label>
              Điều khoản thanh toán
              <textarea
                maxLength={2000}
                value={contract.paymentTerms}
                onChange={(event) =>
                  setContract({ ...contract, paymentTerms: event.target.value })
                }
              />
            </label>
            <label>
              Điều khoản hủy dịch vụ
              <textarea
                maxLength={2000}
                value={contract.cancellationTerms}
                onChange={(event) =>
                  setContract({
                    ...contract,
                    cancellationTerms: event.target.value
                  })
                }
              />
            </label>
            <label>
              Ghi chú nội bộ
              <textarea
                maxLength={2000}
                value={contract.notes}
                onChange={(event) =>
                  setContract({ ...contract, notes: event.target.value })
                }
              />
            </label>
            <label>
              Trạng thái
              <select
                value={contract.status}
                onChange={(event) =>
                  setContract({ ...contract, status: event.target.value })
                }
              >
                <option value="draft">Bản nháp</option>
                <option value="active">Đang hiệu lực</option>
                <option value="terminated">Đã chấm dứt</option>
              </select>
            </label>
            <button disabled={busy}>
              {editing ? "Cập nhật hợp đồng" : "Thêm hợp đồng"}
            </button>
            {editing && (
              <button
                type="button"
                onClick={reset}
              >
                Hủy sửa
              </button>
            )}
          </form>
          <div className="supplier-record-list">
            {filteredContracts.map((item) => (
              <article
                key={item.id}
                className="business-row supplier-record"
              >
                <div>
                  <strong>{item.title}</strong>
                  <p>
                    {partnerName(item.partnerId)} · {item.contractNo} ·{" "}
                    {dateRange(item.validFrom, item.validUntil)}
                  </p>
                  <small>
                    {contractState(item)}
                    {item.signedAt
                      ? ` · Ký ngày ${dateValue(item.signedAt)}`
                      : ""}
                  </small>
                  {item.paymentTerms && <p>Thanh toán: {item.paymentTerms}</p>}
                </div>
                <div className="supplier-record-actions">
                  <button
                    type="button"
                    onClick={() => chooseContract(item)}
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void remove("partner-contracts", item.id)}
                  >
                    Lưu trữ
                  </button>
                </div>
              </article>
            ))}
            {!filteredContracts.length && <p>Chưa có hợp đồng phù hợp.</p>}
          </div>
        </>
      )}
    </section>
  );
}

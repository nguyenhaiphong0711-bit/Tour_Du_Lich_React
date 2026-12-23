"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { PageData } from "@/types/api";
import { listConfig } from "@/lib/admin-config";
import AdminCell from "./admin-cell";
import AdminFilters from "./admin-filters";
import AdminPagination from "./admin-pagination";
import Icon from "./icon";

type Row = Record<string, unknown>;
type Action = { value: string; label: string };
export default function AdminList({
  path,
  resource,
  data,
  selected,
  select,
  mutate
}: {
  path: string;
  resource: string;
  data: PageData;
  selected: string[];
  select: (ids: string[]) => void;
  mutate: (url: string, body?: object, method?: string) => Promise<void>;
}) {
  const [working, setWorking] = useState(false);
  const config = listConfig[resource];
  const permissions = data.permissions || [];
  const trash = path.endsWith("trash");
  const panel =
    !trash && ["tour", "category", "order", "phone-order"].includes(resource);
  const Container = panel ? "section" : "div";
  const showActions = !["user", "coupon"].includes(resource);
  const selectable = ["tour", "category"].includes(resource);
  const rows = (
    Array.isArray(data[config.key]) ? data[config.key] : []
  ) as Row[];
  const columns: [string, string][] = trash
    ? [
        ["name", "Tên tour"],
        ["avatar", "Ảnh đại diện"],
        ["priceNewAdult", "Giá"],
        ["stock", "Còn lại"],
        ["position", "Vị trí"],
        ["status", "Trạng thái"],
        ["createdByFullName", "Tạo bởi"],
        ["deletedByFullName", "Xóa bởi"]
      ]
    : config.columns;
  const idOf = (row: Row) => String(row.id || row._id || "");
  const actions: Action[] = [];
  if (selectable) {
    if (trash) {
      if (permissions.includes("tour-trash")) {
        actions.push({ value: "undo", label: "Khôi phục" });
      }
      if (permissions.includes("tour-delete")) {
        actions.push({ value: "destroy", label: "Xóa vĩnh viễn" });
      }
    } else {
      if (permissions.includes(`${resource}-edit`)) {
        actions.push(
          { value: "active", label: "Hoạt động" },
          { value: "inactive", label: "Tạm dừng" }
        );
      }
      if (permissions.includes(`${resource}-delete`)) {
        actions.push({
          value: "delete",
          label:
            resource === "category" ? "Xóa danh mục" : "Chuyển vào thùng rác"
        });
      }
    }
  }
  const run = async (url: string, body = {}, method = "PATCH") => {
    if (working) {
      return;
    }
    setWorking(true);
    try {
      await mutate(url, body, method);
    } finally {
      setWorking(false);
    }
  };
  const bulk = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("action") || "");
    if (!selected.length || !actions.some((action) => action.value === value)) {
      return;
    }
    if (
      ["delete", "destroy"].includes(value) &&
      !window.confirm(
        value === "destroy"
          ? "Xóa vĩnh viễn các tour đã chọn? Không thể khôi phục."
          : "Xóa các bản ghi đã chọn?"
      )
    ) {
      return;
    }
    void run(`/admin/${resource}/change-multi`, { value, ids: selected });
  };
  const bulkRow =
    actions.length > 0 ? (
      <form
        className={
          trash
            ? "inner-change-status"
            : `bulk-toolbar${selected.length ? " has-selection" : ""}`
        }
        onSubmit={bulk}
      >
        {!trash && (
          <span className={resource === "tour" ? "selection-count" : undefined}>
            {selected.length
              ? `${selected.length} đã chọn`
              : resource === "tour"
                ? "Chọn tour để thao tác hàng loạt"
                : "Chọn danh mục để thao tác hàng loạt"}
          </span>
        )}
        <div className={trash ? "trash-bulk-controls" : "inner-change-status"}>
          <div className="inner-item">
            <select
              name="action"
              aria-label="Thao tác hàng loạt"
              defaultValue=""
              disabled={working}
            >
              <option value="">-- Hành động --</option>
              {actions.map((action) => (
                <option
                  key={action.value}
                  value={action.value}
                >
                  {action.label}
                </option>
              ))}
            </select>
          </div>
          <div className="inner-item">
            <button
              type="submit"
              disabled={working}
            >
              Áp dụng
            </button>
          </div>
        </div>
      </form>
    ) : null;
  return (
    <Container
      className={panel ? "panel list-panel" : "legacy-admin-list"}
      aria-label="Danh sách bản ghi"
    >
      <AdminFilters
        key={path}
        path={path}
        resource={resource}
        data={data}
      >
        {trash ? bulkRow : null}
      </AdminFilters>
      {!trash && bulkRow}
      {panel && (
        <p className="table-scroll-hint">Vuốt ngang để xem các cột còn lại.</p>
      )}
      <div
        className={`table-2${resource === "tour" && !trash ? " tour-table" : ""}`}
        style={resource === "coupon" ? { marginTop: 24 } : undefined}
      >
        <table>
          <thead>
            <tr>
              {selectable && (
                <th className={panel ? "check-cell" : undefined}>
                  <input
                    className="inner-check"
                    type="checkbox"
                    aria-label="Chọn tất cả bản ghi"
                    checked={rows.length > 0 && selected.length === rows.length}
                    onChange={(event) =>
                      select(event.target.checked ? rows.map(idOf) : [])
                    }
                  />
                </th>
              )}
              {columns.map(([key, label]) => (
                <th key={key}>{label}</th>
              ))}
              {showActions && (
                <th
                  className={
                    panel
                      ? "action-cell"
                      : resource === "contact"
                        ? "inner-center"
                        : undefined
                  }
                >
                  {resource === "order"
                    ? "Chi tiết"
                    : panel
                      ? "Thao tác"
                      : "Hành động"}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const id = idOf(row);
              const canEdit =
                config.edit &&
                config.editPermission &&
                (permissions.includes(config.editPermission) ||
                  (resource === "phone-order" &&
                    permissions.includes("setting-manage")));
              const editHref = canEdit
                ? `/admin/${config.edit}/edit/${id}`
                : "";
              return (
                <tr key={id || index}>
                  {selectable && (
                    <td className={panel ? "check-cell" : undefined}>
                      <input
                        className="inner-check"
                        type="checkbox"
                        aria-label={`Chọn ${row.name}`}
                        checked={selected.includes(id)}
                        onChange={(event) =>
                          select(
                            event.target.checked
                              ? [...selected, id]
                              : selected.filter((value) => value !== id)
                          )
                        }
                      />
                    </td>
                  )}
                  {columns.map(([key]) => (
                    <td key={key}>
                      {resource === "coupon" && key === "status" ? (
                        <button
                          type="button"
                          className="coupon-toggle"
                          disabled={working}
                          onClick={() =>
                            void run(`/admin/coupon/${id}`, {
                              status:
                                row.status === "active" ? "inactive" : "active"
                            })
                          }
                        >
                          {row.status === "active"
                            ? "Đang bật · Tạm dừng"
                            : "Đang tắt · Bật lại"}
                        </button>
                      ) : (
                        <AdminCell
                          name={key}
                          value={row[key]}
                          row={{
                            ...row,
                            resource,
                            trash,
                            editHref,
                            categoryName: (
                              data.categoryNames as
                                | Record<string, string>
                                | undefined
                            )?.[String(row.category)]
                          }}
                        />
                      )}
                    </td>
                  ))}
                  {showActions && (
                    <td
                      className={
                        panel
                          ? "action-cell"
                          : resource === "contact"
                            ? "inner-center"
                            : undefined
                      }
                    >
                      <div className="inner-buttons">
                        {!trash && editHref && (
                          <Link
                            className="inner-edit"
                            href={editHref}
                            aria-label="Mở"
                            title={
                              ["order", "phone-order"].includes(resource)
                                ? "Xem chi tiết"
                                : "Chỉnh sửa"
                            }
                          >
                            <Icon
                              name={
                                ["order", "phone-order"].includes(resource)
                                  ? "arrow"
                                  : "edit"
                              }
                              size={17}
                            />
                          </Link>
                        )}
                        {config.edit &&
                          resource !== "order" &&
                          !trash &&
                          permissions.includes(
                            resource.startsWith("setting/")
                              ? "setting-manage"
                              : `${resource}-delete`
                          ) && (
                            <button
                              type="button"
                              className="inner-delete"
                              disabled={working}
                              aria-label="Xóa"
                              title="Xóa"
                              onClick={() => {
                                if (window.confirm("Xóa bản ghi này?")) {
                                  void run(`/admin/${resource}/delete/${id}`);
                                }
                              }}
                            >
                              <Icon
                                name="trash"
                                size={17}
                              />
                            </button>
                          )}
                        {resource === "contact" &&
                          permissions.includes("contact-delete") && (
                            <button
                              type="button"
                              className="inner-delete"
                              disabled={working}
                              aria-label="Xóa"
                              onClick={() => {
                                if (window.confirm("Xóa liên hệ này?")) {
                                  void run(`/admin/contact/delete/${id}`);
                                }
                              }}
                            >
                              <Icon
                                name="trash"
                                size={17}
                              />
                            </button>
                          )}
                        {resource === "coupon" && (
                          <button
                            type="button"
                            className="coupon-toggle"
                            disabled={working}
                            onClick={() =>
                              void run(`/admin/coupon/${id}`, {
                                status:
                                  row.status === "active"
                                    ? "inactive"
                                    : "active"
                              })
                            }
                          >
                            {row.status === "active" ? "Tạm dừng" : "Kích hoạt"}
                          </button>
                        )}
                        {trash && permissions.includes("tour-trash") && (
                          <button
                            type="button"
                            className="inner-undo"
                            aria-label="Khôi phục"
                            title="Khôi phục"
                            disabled={working}
                            onClick={() => void run(`/admin/tour/undo/${id}`)}
                          >
                            <Icon
                              name="refresh"
                              size={17}
                            />
                          </button>
                        )}
                        {trash && permissions.includes("tour-delete") && (
                          <button
                            type="button"
                            className="inner-delete"
                            aria-label="Xóa vĩnh viễn"
                            title="Xóa vĩnh viễn"
                            disabled={working}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Xóa vĩnh viễn tour "${row.name}"? Không thể khôi phục.`
                                )
                              ) {
                                void run(
                                  `/admin/tour/destroy/${id}`,
                                  {},
                                  "DELETE"
                                );
                              }
                            }}
                          >
                            <Icon
                              name="trash"
                              size={17}
                            />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td
                  className="empty-cell"
                  colSpan={
                    columns.length +
                    (selectable ? 1 : 0) +
                    (showActions ? 1 : 0)
                  }
                >
                  Không tìm thấy bản ghi phù hợp.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <AdminPagination
        path={path}
        pagination={data.pagination}
        listCount={rows.length}
      />
    </Container>
  );
}

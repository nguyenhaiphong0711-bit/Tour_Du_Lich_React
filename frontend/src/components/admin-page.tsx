"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { listConfig, menu } from "@/lib/admin-config";
import type { PageData, AdminOrder, PaymentRecord } from "@/types/api";
import AdminChrome from "./admin-chrome";
import ChatAdmin from "./chat-admin";
import TravelAdmin from "./travel-admin";
import GuidePortal from "./guide-portal";
import GuideFeedbackAdmin from "./guide-feedback-admin";
import ContactLinksForm from "./contact-links-form";
import BusinessManagement from "./business-management";
import OperationsCalendar from "./operations-calendar";
import LoyaltyAdmin from "./loyalty-admin";
import WaitlistAdmin from "./waitlist-admin";
import SalesPipeline from "./sales-pipeline";
import OperationsPanel from "./operations-panel";
import DepartureManager from "./departure-manager";
import DepartureOperations from "./departure-operations";
import Icon from "./icon";
import AdminForm from "./admin-form";
import AuthForm from "./auth-form";
import CouponForm from "./coupon-form";
import AdminDashboard from "./admin-dashboard";
import AdminList from "./admin-list";
import PageState from "./page-state";

import OrderDetail from "./order-detail";
import PhoneOrderForm, {
  type Options as PhoneOrderOptions
} from "./phone-order-form";
import PhoneOrderPaymentLink from "./phone-order-payment-link";
import BannerManager from "./banner-manager";
import ReviewAdmin from "./review-admin";
import ReviewCareAdmin from "./review-care-admin";
import ReviewInvitationsAdmin from "./review-invitations-admin";
import { ArticleAdminList, ArticleForm } from "./article-admin";
import PaymentReconciliation from "./payment-reconciliation";
import FinanceCashflowReport from "./finance-cashflow-report";
import PayableApproval from "./payable-approval";

export default function AdminPage({ path }: { path: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const query = search.toString();
  const activeRequest = useRef<AbortController | null>(null);
  const [data, setData] = useState<PageData>({});
  const [errorStatus, setErrorStatus] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const isAuth = path.startsWith("account/");
  const isTrash = path.endsWith("trash");
  const load = useCallback(
    async (message = "") => {
      setNotice(message);
      if (isAuth) {
        setLoading(false);
        return;
      }
      activeRequest.current?.abort();
      const controller = new AbortController();
      activeRequest.current = controller;
      setLoading(true);
      setError("");
      setErrorStatus(0);
      try {
        const result = await api(`/admin/${path}${query ? `?${query}` : ""}`, {
          signal: controller.signal
        });
        if (controller.signal.aborted) {
          return;
        }
        if (result.redirect && result.redirect.startsWith("/admin")) {
          router.replace(result.redirect);
          return;
        }
        setData(result.data || {});
        setSelected([]);
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          error instanceof Error ? error.message : "Chưa tải được dữ liệu.";
        setError(message);
        setErrorStatus(error instanceof ApiError ? error.status : 0);
        if (error instanceof ApiError && error.status === 401) {
          router.replace("/admin/account/login");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [path, query, router, isAuth]
  );
  useEffect(() => {
    void load();
    return () => activeRequest.current?.abort();
  }, [load]);
  if (isAuth) {
    const action = path.split("/")[1];
    if (
      ![
        "login",
        "register",
        "register-initial",
        "forgot-password",
        "otp-password",
        "reset-password"
      ].includes(action)
    ) {
      return (
        <PageState
          title="Trang tài khoản không tồn tại"
          description="Kiểm tra lại đường dẫn."
          href="/admin/account/login"
          label="Về đăng nhập"
        />
      );
    }
    return <AuthForm action={action} />;
  }
  const titles: Record<string, [string, string]> = {
    "travel/list": [
      "Yêu cầu và báo giá",
      "Xử lý đổi lịch, hủy và tour theo yêu cầu."
    ],
    "guide/list": ["Đoàn hướng dẫn viên", "Danh sách khách và check-in vé."],
    "guide-feedback": [
      "Đánh giá hướng dẫn viên",
      "Theo dõi chất lượng phục vụ theo từng đoàn và phản hồi khách hàng."
    ],
    "business/loyalty": [
      "Điểm thưởng và voucher",
      "Điều chỉnh chính sách tích điểm, đổi voucher và xem lịch sử phát hành."
    ],
    "business/waitlist": [
      "Danh sách chờ chỗ",
      "Phân công liên hệ khách khi lịch khởi hành được quan tâm nhưng không còn đủ chỗ."
    ],
    "business/list": [
      "Đối tác và tài chính",
      "Quản lý dịch vụ, chi phí và lợi nhuận tour."
    ],
    "reconciliation/list": [
      "Đối soát thanh toán",
      "Theo dõi giao dịch cần kiểm tra, lưu kết quả xử lý và lịch sử đối soát."
    ],
    "finance-report/list": [
      "Dòng tiền tài chính",
      "Tổng hợp thu, hoàn, chi phí, công nợ và chênh lệch quyết toán chuyến."
    ],
    "payable-approval/list": [
      "Duyệt khoản chi nhà cung cấp",
      "Kiểm tra đề nghị thanh toán trước khi ghi nhận vào sổ công nợ."
    ],
    "schedule/list": [
      "Lịch điều hành theo tháng",
      "Quản lý đội, phân công và theo dõi lịch theo quyền nhân viên."
    ],
    "operations/list": [
      "Vận hành và CRM",
      "Khách hàng, đoàn tour, hoàn tiền và báo cáo."
    ],
    "operations/pipeline": [
      "Sales Pipeline",
      "Theo dõi khách tiềm năng, lịch tư vấn và báo giá tour."
    ],
    "departure/list": [
      "Lịch khởi hành",
      "Quản lý ngày đi, giá và số chỗ cho từng lịch."
    ],
    "departure-operations/list": [
      "Điều hành chuyến đi",
      "Chuẩn bị, theo dõi sự cố, cập nhật lịch trình và chốt từng chuyến."
    ],
    "departure-settlement/list": [
      "Quyết toán chuyến tour",
      "Đối soát doanh thu thực thu, hoàn tiền và chi phí từng chuyến đã chốt."
    ],
    "phone-order/list": [
      "Đặt tour tổng đài",
      "Theo dõi các đơn đặt hộ qua điện thoại."
    ],
    "phone-order/create": [
      "Đặt tour hộ khách",
      "Nhập thông tin khách, chọn tour và phương thức thanh toán."
    ],
    "chat/list": [
      "Chat khách hàng",
      "Trao đổi trực tiếp với khách trên website."
    ],
    "review/list": [
      "Đánh giá và bình luận",
      "Xem phản hồi của khách theo danh mục, tour và bài viết."
    ],
    "review/invitations": [
      "Theo dõi thư mời đánh giá",
      "Kiểm tra trạng thái gửi thư và xếp lại những thư thất bại còn đủ điều kiện."
    ],
    "review/care": [
      "Chăm sóc và theo dõi đánh giá",
      "Theo dõi đánh giá 1–2 sao, phân công nhân viên và ghi nhận kết quả chăm sóc."
    ],
    "blog/list": [
      "Quản lý tin tức",
      "Thêm và cập nhật bài viết hiển thị trên blog."
    ],
    "blog/create": ["Thêm bài viết", "Soạn nội dung và chọn ảnh đại diện."],
    "banner/list": [
      "Quản lý banner",
      "Sắp xếp banner trang chủ và liên kết đến tour, danh mục hoặc ưu đãi."
    ],
    dashboard: [
      "Tổng quan",
      "Theo dõi hoạt động kinh doanh và những chuyến đi sắp tới."
    ],
    "profile/edit": [
      "Tài khoản của tôi",
      "Quản lý thông tin cá nhân và ảnh đại diện."
    ],
    "profile/change-password": [
      "Đổi mật khẩu",
      "Cập nhật mật khẩu cho tài khoản đang đăng nhập."
    ],
    "tour/list": [
      "Quản lý tour",
      "Tạo, cập nhật và theo dõi các hành trình của bạn."
    ],
    "order/list": [
      "Đơn đặt tour",
      "Theo dõi yêu cầu đặt chỗ, thanh toán và trạng thái xử lý."
    ],
    "tour/trash": [
      "Thùng rác tour",
      "Khôi phục hoặc xóa vĩnh viễn những tour đã đưa vào thùng rác."
    ],
    "user/list": [
      "Khách hàng",
      "Tài khoản khách hàng đã xác minh email, lịch sử đặt tour và tổng giá trị thanh toán."
    ],
    "contact/list": [
      "Thông tin liên hệ",
      "Danh sách email liên hệ và đăng ký nhận tin từ website."
    ],
    "coupon/list": [
      "Mã giảm giá",
      "Tạo và quản lý các ưu đãi cho khách đặt tour."
    ],
    "setting/account-admin/list": [
      "Tài khoản quản trị",
      "Quản lý thành viên và quyền truy cập hệ thống."
    ],
    "setting/role/list": [
      "Phân quyền",
      "Quản lý nhóm quyền và các chức năng được phép sử dụng."
    ],
    "category/list": [
      "Danh mục tour",
      "Sắp xếp hành trình theo hệ thống danh mục do bạn tạo."
    ],
    "setting/contact-links": [
      "Liên kết tư vấn",
      "Quản lý Facebook, Zalo và số gọi nhanh trên website."
    ],
    "setting/list": [
      "Cài đặt hệ thống",
      "Quản lý website, tài khoản và nhóm quyền."
    ]
  };
  const pageTitle = titles[path]?.[0] || data.pageTitle || "Quản trị";
  const permissions = data.permissions || [];
  const resource = path
    .split("/")
    .slice(0, path.startsWith("setting/") ? 2 : 1)
    .join("/");
  const config = listConfig[resource];
  const isList = path.endsWith("list") || path.endsWith("trash");
  const isForm =
    !path.startsWith("blog/") &&
    (path.includes("/create") ||
      path.includes("/edit") ||
      [
        "setting/website-info",
        "setting/branding",
        "profile/change-password"
      ].includes(path));
  const mutate = async (url: string, body = {}, method = "PATCH") => {
    try {
      const result = await api(url, { method, body: JSON.stringify(body) });
      await load(result.message || "Đã cập nhật.");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Chưa thực hiện được thao tác."
      );
    }
  };
  return (
    <AdminChrome
      path={path}
      data={data}
      logout={() => {
        void api("/admin/account/logout", { method: "POST", body: "{}" })
          .then(() => router.replace("/admin/account/login"))
          .catch((error) => setError(error.message));
      }}
    >
      {error &&
        (errorStatus === 403 ? (
          <PageState
            title="Bạn chưa có quyền truy cập"
            description="Nhờ quản trị viên gán nhóm quyền phù hợp cho tài khoản của bạn."
            href="/admin/profile/edit"
            label="Xem thông tin tài khoản"
          />
        ) : errorStatus === 404 ? (
          <PageState
            title="Trang quản trị không tồn tại"
            description="Kiểm tra lại đường dẫn hoặc quay về trang quản trị."
            href="/admin"
            label="Về quản trị"
          />
        ) : (
          <div
            role="alert"
            className="error"
          >
            <p>{error}</p>
            <button onClick={() => void load()}>Thử lại</button>
          </div>
        ))}
      {notice && (
        <p
          role="status"
          className="success"
        >
          {notice}
        </p>
      )}
      {loading ? (
        <p role="status">Đang tải…</p>
      ) : (
        !error && (
          <>
            <div className="page-heading">
              <div className="page-heading-copy">
                <div className="page-eyebrow">
                  QUẢN TRỊ / {pageTitle.toUpperCase()}
                </div>
                <h1 className="box-title">{pageTitle}</h1>
                {titles[path]?.[1] && (
                  <p className="page-description">{titles[path][1]}</p>
                )}
              </div>
              <div className="page-heading-actions">
                {path === "phone-order/list" && (
                  <Link
                    className="btn btn-primary"
                    href="/admin/phone-order/create"
                  >
                    Đặt tour hộ
                  </Link>
                )}
                {path === "setting/role/list" && (
                  <button
                    className="btn btn-outline"
                    type="button"
                    onClick={() =>
                      void mutate(
                        "/admin/setting/role/accountant-template",
                        {},
                        "POST"
                      )
                    }
                  >
                    Tạo nhóm quyền Kế toán
                  </button>
                )}
                {resource === "tour" &&
                  !isTrash &&
                  permissions.includes("tour-trash") && (
                    <Link
                      className="btn btn-outline"
                      href="/admin/tour/trash"
                    >
                      <Icon
                        name="trash"
                        size={17}
                      />
                      Thùng rác
                    </Link>
                  )}
                {isList &&
                  ["tour", "category"].includes(resource) &&
                  config?.edit &&
                  config.createPermission &&
                  !isTrash &&
                  permissions.includes(config.createPermission) && (
                    <Link
                      className="btn btn-primary"
                      href={`/admin/${config.edit}/create`}
                    >
                      <Icon
                        name="plus"
                        size={18}
                      />
                      {resource === "category"
                        ? "Tạo danh mục"
                        : resource === "tour"
                          ? "Tạo tour mới"
                          : "Tạo mới"}
                    </Link>
                  )}
              </div>
            </div>
            {path === "setting/contact-links" && (
              <ContactLinksForm
                initial={
                  data.contactLinks as {
                    facebookUrl: string;
                    zaloUrl: string;
                    supportPhone: string;
                  }
                }
                refresh={(message) => void load(message)}
              />
            )}
            {path === "business/loyalty" && (
              <LoyaltyAdmin
                initial={data}
                refresh={(message) => void load(message)}
              />
            )}
            {path === "business/waitlist" && <WaitlistAdmin />}
            {path === "schedule/list" && (
              <OperationsCalendar
                permissions={permissions}
                currentAccountId={String(data.account?.id || "")}
              />
            )}
            {path === "business/list" && (
              <BusinessManagement
                initial={
                  data as unknown as React.ComponentProps<
                    typeof BusinessManagement
                  >["initial"]
                }
              />
            )}
            {path === "reconciliation/list" && (
              <PaymentReconciliation
                canViewOrders={
                  permissions.includes("order-view") ||
                  permissions.includes("setting-manage")
                }
              />
            )}
            {path === "finance-report/list" && <FinanceCashflowReport />}
            {path === "payable-approval/list" && (
              <PayableApproval
                initial={
                  data as unknown as React.ComponentProps<
                    typeof PayableApproval
                  >["initial"]
                }
              />
            )}
            {path === "operations/list" && (
              <OperationsPanel
                initial={
                  data as unknown as React.ComponentProps<
                    typeof OperationsPanel
                  >["initial"]
                }
              />
            )}
            {path === "operations/pipeline" && <SalesPipeline />}
            {path === "departure/list" && (
              <DepartureManager
                initial={
                  data as unknown as React.ComponentProps<
                    typeof DepartureManager
                  >["initial"]
                }
              />
            )}
            {path === "departure-operations/list" && (
              <DepartureOperations
                canManageOperations
                canSettleFinance={permissions.some((permission) =>
                  [
                    "finance-reconcile",
                    "business-manage",
                    "setting-manage"
                  ].includes(permission)
                )}
              />
            )}
            {path === "departure-settlement/list" && (
              <DepartureOperations
                canManageOperations={false}
                canSettleFinance
              />
            )}
            {path === "travel/list" && <TravelAdmin />}
            {path === "guide/list" && <GuidePortal />}
            {path === "guide-feedback" && <GuideFeedbackAdmin />}
            {path === "chat/list" && <ChatAdmin initial={data.conversations} />}
            {path === "dashboard" && <AdminDashboard data={data} />}
            {path === "review/list" && (
              <ReviewAdmin
                key={query}
                data={data}
                query={query}
              />
            )}
            {path === "review/invitations" && (
              <ReviewInvitationsAdmin
                key={query}
                data={data}
                query={query}
                refresh={(message) => void load(message)}
              />
            )}
            {path === "review/care" && (
              <ReviewCareAdmin
                initial={
                  data as unknown as React.ComponentProps<
                    typeof ReviewCareAdmin
                  >["initial"]
                }
              />
            )}
            {path === "blog/list" && (
              <ArticleAdminList
                data={data}
                remove={(id) => mutate(`/admin/blog/delete/${id}`)}
              />
            )}
            {(path === "blog/create" || path.startsWith("blog/edit/")) && (
              <ArticleForm
                key={path}
                article={data.article || null}
              />
            )}
            {path === "banner/list" && (
              <BannerManager
                data={data}
                refresh={(message) => void load(message)}
              />
            )}
            {resource === "coupon" && (
              <CouponForm
                refresh={(message) => void load(message)}
                coupons={
                  (data.couponList || []) as {
                    id?: string;
                    _id?: string;
                    code: string;
                    percent: number;
                    usageLimit?: number;
                    perCustomerLimit?: number;
                    claimable?: boolean;
                    claimLimit?: number;
                    claimedCount?: number;
                    usedCount?: number;
                    reservedCount?: number;
                    expiresAt: string;
                    status: string;
                  }[]
                }
              />
            )}
            {isList && config && resource !== "coupon" && (
              <>
                {resource === "tour" &&
                  !isTrash &&
                  data.summary !== undefined && (
                    <div className="list-metrics">
                      {Object.entries(
                        data.summary as Record<string, number>
                      ).map(([key, count]) => (
                        <div
                          className="list-metric"
                          key={key}
                        >
                          <span>
                            {
                              (
                                {
                                  total: "Tất cả tour",
                                  active: "Đang hoạt động",
                                  inactive: "Đang tạm dừng"
                                } as Record<string, string>
                              )[key]
                            }
                          </span>
                          <strong>{count}</strong>
                          {key !== "total" && (
                            <i
                              className={`status-dot ${key === "active" ? "green" : "amber"}`}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                <AdminList
                  path={path}
                  resource={resource}
                  data={data}
                  selected={selected}
                  select={setSelected}
                  mutate={mutate}
                />
              </>
            )}
            {path === "phone-order/create" && (
              <PhoneOrderForm initial={data as PhoneOrderOptions} />
            )}
            {path.startsWith("phone-order/edit/") &&
              data.orderDetail !== undefined && (
                <>
                  <PhoneOrderPaymentLink
                    order={data.orderDetail as AdminOrder}
                    onCancelled={() => void load("Đã hủy đơn.")}
                  />
                  <OrderDetail
                    order={data.orderDetail as AdminOrder}
                    payments={(data.payments || []) as PaymentRecord[]}
                  />
                </>
              )}
            {path.startsWith("order/edit/") &&
              data.orderDetail !== undefined && (
                <OrderDetail
                  order={data.orderDetail as AdminOrder}
                  payments={(data.payments || []) as PaymentRecord[]}
                />
              )}
            {isForm && path !== "phone-order/create" && (
              <AdminForm
                key={path + String((data.tourDetail || {}).updatedAt || "")}
                path={path}
                data={data}
                refresh={(message) => void load(message)}
              />
            )}
            {path === "setting/list" && (
              <div className="section-9">
                {menu
                  .filter((item) => item.path.startsWith("setting/"))
                  .map((item) => (
                    <Link
                      className="inner-item"
                      key={item.path}
                      href={`/admin/${item.path}`}
                    >
                      <div className="inner-icon">
                        <Icon name="settings" />
                      </div>
                      <div className="inner-text">{item.label}</div>
                    </Link>
                  ))}
              </div>
            )}
          </>
        )
      )}
    </AdminChrome>
  );
}

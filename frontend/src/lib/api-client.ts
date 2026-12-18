import type { ApiResponse, PageData } from "@/types/api";

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export const api = async <T = PageData>(path: string, options: RequestInit = {}): Promise<ApiResponse<T>> => {
  const base = process.env.NEXT_PUBLIC_API_URL || "/api/v1";
  const headers = new Headers(options.headers);
  if(options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${base}${path}`, { ...options, headers, credentials: "include", cache: "no-store" });
  let result: ApiResponse<T>;
  try {
    result = await response.json();
  } catch {
    throw new ApiError("Backend không trả JSON API. Kiểm tra API_INTERNAL_URL và chạy backend mới bằng yarn dev:be ở thư mục gốc.", response.status || 502);
  }
  if(!response.ok || result.code === "error") {
    throw new ApiError(result.message || (response.status === 401 ? "Vui lòng đăng nhập lại." : "Không thể xử lý yêu cầu."), response.status);
  }
  return result;
};

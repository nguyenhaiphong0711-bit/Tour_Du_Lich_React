import "server-only";
import { cookies } from "next/headers";
import type { ApiResponse, PageData } from "@/types/api";

export class ServerApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export const serverApi = async <T = PageData>(path: string): Promise<ApiResponse<T>> => {
  const base = process.env.API_INTERNAL_URL || "http://localhost:5000/api/v1";
  const cookieStore = await cookies();
  const response = await fetch(`${base}${path}`, {
    headers: { cookie: cookieStore.toString() },
    cache: "no-store"
  });
  const result = await response.json() as ApiResponse<T>;
  if(!response.ok || result.code === "error") {
    throw new ServerApiError(result.message || "Không thể tải dữ liệu.", response.status);
  }
  return result;
};

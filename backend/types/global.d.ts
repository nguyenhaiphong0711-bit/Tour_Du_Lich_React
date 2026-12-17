// Biến đường dẫn dùng bởi các controller gốc trong giai đoạn chuyển đổi.
declare var pathAdmin: string;

type TourRequest = Omit<import("express").Request, "query" | "params"> & {
  query: Record<string, string>;
  params: Record<string, string>;
  permissions: string[];
  account: {
    id: string;
    email: string;
    fullName: string;
    role?: string;
    tokenVersion?: number;
  };
  settingWebsiteInfo: Record<string, string>;
  file?: { path: string };
  files?: Record<string, { path: string }[]>;
};
type TourResponse = import("express").Response;
type TourNext = import("express").NextFunction;

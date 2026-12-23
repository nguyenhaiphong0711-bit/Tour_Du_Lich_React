export interface ApiEnvelope<T> {
  code: "success" | "error";
  data?: T;
  message?: string;
  redirect?: string;
}

export interface AccountDto {
  id?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  avatar?: string;
  role?: string;
  roleName?: string;
  positionCompany?: string;
  status?: string;
}

export interface SiteDto {
  websiteName?: string;
  phone?: string;
  facebookUrl?: string;
  zaloUrl?: string;
  supportPhone?: string;
  email?: string;
  address?: string;
  logo?: string;
  favicon?: string;
  categoryIdSection4?: string;
  bankName?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
}

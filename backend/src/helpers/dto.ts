import { publicData } from "./response";
import type { AccountDto, SiteDto } from "../types/api";

const stringFields = <K extends string>(value: unknown, fields: readonly K[]): Partial<Record<K, string>> => {
  const source = publicData(value);
  const result: Partial<Record<K, string>> = {};
  if(!source || typeof source !== "object") {
    return result;
  }
  const record = source as Record<string, unknown>;
  for(const field of fields) {
    if(typeof record[field] === "string") {
      result[field] = record[field] as string;
    }
  }
  return result;
};

export const accountDto = (value: unknown): AccountDto => {
  return stringFields(value, [
    "id", "fullName", "email", "phone", "avatar", "role", "roleName", "positionCompany", "status"
  ] as const);
};

export const siteDto = (value: unknown): SiteDto => {
  return stringFields(value, [
    "websiteName", "phone", "facebookUrl", "zaloUrl", "supportPhone", "email", "address", "logo", "favicon", "categoryIdSection4",
    "bankName", "bankAccountName", "bankAccountNumber"
  ] as const);
};

export const contextDto = (locals: Record<string, unknown>): Record<string, unknown> => {
  const context: Record<string, unknown> = {};
  for(const field of ["permissions", "adminSection", "categoryList", "cityList", "paymentAvailable"]) {
    if(locals[field] !== undefined) {
      context[field] = publicData(locals[field]);
    }
  }
  if(locals.account) {
    context.account = accountDto(locals.account);
  }
  if(locals.settingWebsiteInfo) {
    context.settingWebsiteInfo = siteDto(locals.settingWebsiteInfo);
  }
  return context;
};

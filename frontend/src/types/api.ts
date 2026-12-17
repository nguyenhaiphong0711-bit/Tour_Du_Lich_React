export interface Entity {
  id: string;
  _id?: string;
  name: string;
  slug?: string;
  avatar?: string;
  children?: Entity[];
}
export interface Tour extends Entity {
  category?: string;
  status?: string;
  images?: string[];
  priceAdult: number;
  priceNewAdult: number;
  priceChildren: number;
  priceNewChildren: number;
  priceBaby: number;
  priceNewBaby: number;
  stockAdult: number;
  stockChildren: number;
  stockBaby: number;
  departureDate?: string;
  departureDateFormat?: string;
  time?: string;
  vehicle?: string;
  information?: string;
  schedules?: { title: string; description: string }[];
  locations?: string[];
  cityList?: Entity[];
  canBook?: boolean | object | null;
  updatedAt?: string;
}
export interface CartItem {
  tourId: string;
  locationFrom: string;
  quantityAdult: number;
  quantityChildren: number;
  quantityBaby: number;
  checked?: boolean;
}
export interface CartDetail extends CartItem {
  name: string;
  avatar?: string;
  slug: string;
  cityName: string;
  priceNewAdult: number;
  priceNewChildren: number;
  priceNewBaby: number;
}
export interface PageData {
  pageTitle?: string;
  permissions?: string[];
  account?: { id: string; fullName: string; email: string };
  settingWebsiteInfo?: { websiteName: string; logo?: string; phone?: string; address?: string; bankName?: string; bankAccountName?: string; bankAccountNumber?: string };
  categoryList?: Entity[];
  cityList?: Entity[];
  tourListSection2?: Tour[];
  categorySections?: { category: Entity; tours: Tour[] }[];
  tourDetail?: Tour;
  tourList?: Tour[];
  pagination?: { currentPage?: number; totalPage?: number; totalPages?: number; page?: number; totalRecord?: number; total?: number; limit?: number };
  paymentAvailable?: { vnpay: boolean; zalopay: boolean };
  [key: string]: unknown;
}
export interface ApiResponse<T = PageData> {
  code: "success" | "error";
  message?: string;
  page?: string;
  data?: T;
  redirect?: string;
  cart?: CartDetail[];
  orderCode?: string;
  phone?: string;
  discount?: number;
}

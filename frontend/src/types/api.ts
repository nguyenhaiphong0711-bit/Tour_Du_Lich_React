export interface Entity {
  id: string;
  _id?: string;
  name: string;
  slug?: string;
  status?: string;
  avatar?: string;
  children?: Entity[];
}
export interface Departure {
  id: string;
  departureDate: string;
  priceNewAdult: number;
  priceNewChildren: number;
  priceNewBaby: number;
  stockAdult: number;
  stockChildren: number;
  stockBaby: number;
  status?: string;
}
export interface Tour extends Entity {
  managedDepartures?: boolean;
  departures?: Departure[];
  stops?: { name: string; lat: number; lng: number }[];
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
  departureId?: string;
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
  departureDate?: string;
  stockAdult: number;
  stockChildren: number;
  stockBaby: number;
  priceNewAdult: number;
  priceNewChildren: number;
  priceNewBaby: number;
}
export interface Banner {
  id: string;
  title: string;
  placement: "horizontal" | "vertical" | "news-left" | "news-right";
  image: string;
  source: "tour" | "category" | "article" | "upload";
  sourceId: string;
  imageIndex: number;
  target: "tour" | "category" | "article" | "promotion";
  targetId: string;
  href: string;
  position: number;
  status: "active" | "inactive";
}
export interface BannerSlide {
  id: string;
  title: string;
  image: string;
  placement: "horizontal" | "vertical" | "news-left" | "news-right";
  href: string;
}
export interface Article {
  id: string;
  title: string;
  slug: string;
  summary: string;
  image: string;
  content?: string;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt?: string;
}
export interface PageData {
  article?: Article | null;
  articles?: Article[];
  articleList?: Article[];

  banners?: BannerSlide[];
  bannerList?: Banner[];
  bannerArticles?: Article[];
  bannerTours?: (Entity & { images?: string[] })[];
  bannerCategories?: Entity[];

  pageTitle?: string;
  permissions?: string[];
  account?: { id: string; fullName: string; email: string };
  settingWebsiteInfo?: { facebookUrl?: string; zaloUrl?: string; supportPhone?: string; websiteName: string; email?: string; favicon?: string; logo?: string; phone?: string; address?: string; bankName?: string; bankAccountName?: string; bankAccountNumber?: string };
  breadcrumb?: Entity[];
  categoryDetail?: Entity & { description?: string };
  categoryList?: Entity[];
  cityList?: Entity[];
  tourListSection2?: Tour[];
  categorySections?: { category: Entity; tours: Tour[] }[];
  tourDetail?: Tour;
  tourList?: Tour[];
  pagination?: { skip?: number; currentPage?: number; totalPage?: number; totalPages?: number; page?: number; totalRecord?: number; total?: number; limit?: number };
  paymentAvailable?: { vnpay: boolean; zalopay: boolean };
  [key: string]: unknown;
}
export interface ApiResponse<T = PageData> {
  code: "success" | "error";
  message?: string;
  data?: T;
  redirect?: string;
  cart?: CartDetail[];
  orderCode?: string;
  phone?: string;
  discount?: number;
  subTotal?: number;
  total?: number;
  couponCode?: string;
}

export interface OrderItemDetail {
  departureId?: string;
  tourId: string;
  name?: string;
  avatar?: string;
  locationFrom?: string;
  cityName?: string;
  departureDate?: string;
  departureDateFormat?: string;
  quantityAdult: number;
  quantityChildren: number;
  quantityBaby: number;
  priceNewAdult?: number;
  priceNewChildren?: number;
  priceNewBaby?: number;
}
export interface AdminOrder {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  items: OrderItemDetail[];
  subTotal?: number;
  discount?: number;
  total?: number;
  couponCode?: string;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  paymentReview?: boolean;
  paymentReviewResolvedAt?: string;
  customItinerary?: string;
  paymentPlan?: string;
  paidAmount?: number;
  balanceDueAt?: string;
  note?: string;
  paymentMethodName?: string;
  statusName?: string;
  paymentStatusName?: string;
  createdAtFormat?: string;
  stockReleased?: boolean;
  createdAt?: string;
  paidAt?: string;
  reservationExpiresAt?: string;
}
export interface PaymentRecord {
  id: string;
  reference: string;
  provider: string;
  providerTransaction?: string;
  amount: number;
  status: string;
  createdAt?: string;
  paidAt?: string;
}

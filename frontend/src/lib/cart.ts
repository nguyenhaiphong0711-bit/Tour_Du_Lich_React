import type { CartDetail, CartItem } from "@/types/api";

export const cartKey = (item: CartItem) => `${item.tourId}:${item.departureId || ""}:${item.locationFrom}`;

export const cartPayload = (item: CartItem): CartItem => ({
  tourId: item.tourId,
  ...(item.departureId ? { departureId: item.departureId } : {}),
  locationFrom: item.locationFrom,
  quantityAdult: item.quantityAdult,
  quantityChildren: item.quantityChildren,
  quantityBaby: item.quantityBaby,
  checked: item.checked !== false
});

export const readCart = (): CartItem[] => {
  try {
    const data: unknown = JSON.parse(localStorage.getItem("tour-cart") || "[]");
    if(!Array.isArray(data)) {
      return [];
    }
    const result: CartItem[] = [];
    const seen = new Set<string>();
    for(const value of data) {
      if(!value || typeof value !== "object" || typeof value.tourId !== "string" || typeof value.locationFrom !== "string") {
        continue;
      }
      const quantity = (input: unknown) => typeof input === "number" && Number.isSafeInteger(input) && input >= 0 ? input : 0;
      const item: CartItem = {
        tourId: value.tourId,
        ...(typeof value.departureId === "string" ? { departureId: value.departureId } : {}),
        locationFrom: value.locationFrom,
        quantityAdult: quantity(value.quantityAdult),
        quantityChildren: quantity(value.quantityChildren),
        quantityBaby: quantity(value.quantityBaby),
        checked: value.checked !== false
      };
      if(!seen.has(cartKey(item))) {
        result.push(item);
        seen.add(cartKey(item));
      }
    }
    return result;
  } catch {
    return [];
  }
};

export const saveCart = (items: CartItem[]): boolean => {
  try {
    if(items.length) {
      localStorage.setItem("tour-cart", JSON.stringify(items.map(cartPayload)));
    } else {
      localStorage.removeItem("tour-cart");
    }
    window.dispatchEvent(new Event("tour-cart-change"));
    return true;
  } catch {
    return false;
  }
};

export const lineTotal = (item: CartDetail) => item.quantityAdult * item.priceNewAdult +
  item.quantityChildren * item.priceNewChildren + item.quantityBaby * item.priceNewBaby;

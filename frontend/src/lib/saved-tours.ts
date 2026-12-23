"use client";
export type SavedKind = "wishlist" | "compare" | "viewed";
export const readSaved = (kind: SavedKind): string[] => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem("tour-" + kind) || "[]");
    return Array.isArray(value) ? value.filter(item => typeof item === "string" && /^[a-f0-9]{24}$/i.test(item)) : [];
  } catch {
    return [];
  }
};
export const writeSaved = (kind: SavedKind, ids: string[]) => {
  try {
    localStorage.setItem("tour-" + kind, JSON.stringify(ids));
    window.dispatchEvent(new Event("tour-saved-change"));
    return true;
  } catch {
    return false;
  }
};

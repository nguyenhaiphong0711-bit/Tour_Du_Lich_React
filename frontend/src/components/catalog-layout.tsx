"use client";
import { createContext, useState, type ReactNode } from "react";
export const CatalogFilters = createContext<() => void>(() => {});
export default function CatalogLayout({
  filter,
  children
}: {
  filter: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <CatalogFilters.Provider value={() => setOpen(true)}>
      <div className="section-9">
        <div className="container">
          <div className="inner-wrap">
            <aside className={`inner-left${open ? " active" : ""}`}>
              {filter}
              <div
                className="inner-overlay"
                onClick={() => setOpen(false)}
              />
            </aside>
            <section className="inner-right">{children}</section>
          </div>
        </div>
      </div>
    </CatalogFilters.Provider>
  );
}

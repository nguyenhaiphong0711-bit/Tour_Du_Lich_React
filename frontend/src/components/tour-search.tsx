import type { Entity } from "@/types/api";
export default function TourSearch({
  cities = [],
  query = new URLSearchParams()
}: {
  cities?: Entity[];
  query?: URLSearchParams;
}) {
  return (
    <form
      className="box-filter"
      action="/search"
    >
      <div className="inner-head">
        <div className="inner-title">Bộ Lọc</div>
        <i className="fa-solid fa-filter" />
      </div>
      <div className="inner-body">
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="locationFrom"
          >
            Điểm đi
          </label>
          <select
            id="locationFrom"
            name="locationFrom"
            defaultValue={query.get("locationFrom") || ""}
          >
            <option value="">-- Chọn điểm đi --</option>
            {cities.map((city) => (
              <option
                key={city.id}
                value={city.id}
              >
                {city.name}
              </option>
            ))}
          </select>
        </div>
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="locationTo"
          >
            Điểm đến
          </label>
          <input
            id="locationTo"
            name="locationTo"
            list="tour-destinations"
            defaultValue={query.get("locationTo") || ""}
            placeholder="-- Chọn điểm đến --"
          />
          <datalist id="tour-destinations">
            {cities.map((city) => (
              <option
                key={city.id}
                value={city.name}
              />
            ))}
          </datalist>
        </div>
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="departureDate"
          >
            Ngày khởi hành
          </label>
          <input
            id="departureDate"
            type="date"
            name="departureDate"
            defaultValue={query.get("departureDate") || ""}
          />
        </div>
        <div className="inner-group">
          <div className="inner-label">Số Lượng Hành Khách</div>
          <div className="inner-input-list">
            {[
              ["stockAdult", "Người lớn"],
              ["stockChildren", "Trẻ em"],
              ["stockBaby", "Em bé"]
            ].map(([name, label]) => (
              <div
                className="inner-input-item"
                key={name}
              >
                <label
                  className="inner-input-label"
                  htmlFor={name}
                >
                  {label}
                </label>
                <input
                  id={name}
                  name={name}
                  type="number"
                  min="0"
                  step="1"
                  defaultValue={query.get(name) || "0"}
                />
              </div>
            ))}
          </div>
        </div>
        <div className="inner-group">
          <label
            className="inner-label"
            htmlFor="price"
          >
            Mức giá
          </label>
          <select
            id="price"
            name="price"
            defaultValue={query.get("price") || ""}
          >
            <option value="">-- Chọn khoảng giá --</option>
            <option value="0-999999">Dưới 1tr</option>
            <option value="1000000-3000000">Từ 1tr đến 3tr</option>
            <option value="3000000-6000000">Từ 3tr đến 6tr</option>
            <option value="6000000-10000000">Từ 6tr đến 10tr</option>
            <option value="10000000-1000000000">Trên 10tr</option>
          </select>
        </div>
        <div className="inner-group">
          <button
            className="inner-button"
            aria-label="Tìm tour"
          >
            Áp Dụng
          </button>
        </div>
      </div>
    </form>
  );
}

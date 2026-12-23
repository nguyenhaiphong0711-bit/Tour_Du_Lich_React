"use client";
import { useEffect, useRef, useState } from "react";

export default function ImageField({
  name,
  label,
  value,
  branding = false,
  fullWidth = false
}: {
  name: string;
  label: string;
  value: string;
  branding?: boolean;
  fullWidth?: boolean;
}) {
  const [preview, setPreview] = useState(value);
  const [file, setFile] = useState<File>();
  const [clear, setClear] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!file) {
      setPreview(clear ? "" : value);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, value, clear]);
  return (
    <div className={`inner-group${fullWidth ? " inner-two-col" : ""}`}>
      <label
        className="inner-label"
        htmlFor={`upload-${name}`}
      >
        {label}
      </label>
      <div className="inner-upload-image">
        <input
          ref={inputRef}
          id={`upload-${name}`}
          name={name}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={(event) => {
            const selected = event.target.files?.[0];
            setError("");
            if (
              selected &&
              (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(
                selected.type
              ) ||
                selected.size > 5 * 1024 * 1024)
            ) {
              setError("Chọn PNG, JPG, WebP hoặc GIF tối đa 5 MB.");
              event.target.value = "";
              setFile(undefined);
              return;
            }
            setFile(selected);
            if (selected) {
              setClear(false);
            }
          }}
        />
      </div>
      {branding && (
        <p className="field-hint">PNG, JPG, WebP hoặc GIF, tối đa 5 MB.</p>
      )}
      {preview && (
        <div className={branding ? "branding-preview" : "image-preview"}>
          <img
            alt={`Xem trước ${label.toLowerCase()}`}
            src={preview}
          />
        </div>
      )}
      {branding && (
        <p className="field-hint">
          Logo hiển thị trong khung 180 × 60 px, giữ nguyên tỷ lệ.
        </p>
      )}
      {value && (
        <label className="row">
          <input
            type="checkbox"
            name={`clear${name[0].toUpperCase()}${name.slice(1)}`}
            value="true"
            checked={clear}
            onChange={(event) => {
              const checked = event.target.checked;
              setClear(checked);
              if (checked && inputRef.current) {
                inputRef.current.value = "";
                setFile(undefined);
              }
            }}
          />
          Gỡ ảnh hiện tại
        </label>
      )}
      {error && (
        <p
          className="error"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}

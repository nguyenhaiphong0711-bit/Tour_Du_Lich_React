"use client";
import { useEffect, useRef, useState, type DragEvent } from "react";

export interface GalleryImage {
  id: string;
  url: string;
  file?: File;
}

interface Props {
  images: GalleryImage[];
  onChange: (images: GalleryImage[]) => void;
  disabled?: boolean;
}

export default function ImageManager({
  images,
  onChange,
  disabled = false
}: Props) {
  const [error, setError] = useState("");
  const temporaryUrls = useRef(new Set<string>());
  useEffect(() => {
    const urls = temporaryUrls.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const addFiles = (files: File[]) => {
    if (disabled) {
      return;
    }
    if (images.length + files.length > 10) {
      setError("Chỉ được chọn tối đa 10 ảnh.");
      return;
    }
    for (const file of files) {
      if (
        !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
          file.type
        )
      ) {
        setError("Chỉ chấp nhận ảnh JPG, PNG, WebP hoặc GIF.");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError("Mỗi ảnh không được vượt quá 5 MB.");
        return;
      }
    }
    const added = files.map((file) => {
      const url = URL.createObjectURL(file);
      temporaryUrls.current.add(url);
      return { id: crypto.randomUUID(), url, file };
    });
    onChange([...images, ...added]);
    setError("");
  };
  const move = (from: number, to: number) => {
    if (disabled || from === to || from < 0 || to < 0 || to >= images.length) {
      return;
    }
    const next = [...images];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };
  const drop = (event: DragEvent<HTMLElement>, target?: number) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer.files.length) {
      addFiles(Array.from(event.dataTransfer.files));
      return;
    }
    const id = event.dataTransfer.getData("application/x-tour-image");
    if (id && target !== undefined) {
      move(
        images.findIndex((image) => image.id === id),
        target
      );
    }
  };
  return (
    <section
      className="gallery-editor"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => drop(event)}
    >
      <div className="inner-label">Bộ sưu tập ảnh</div>
      <label className="drop-zone">
        Thêm ảnh hoặc kéo tệp vào đây
        <input
          aria-label="Thêm ảnh bộ sưu tập"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          onChange={(event) => {
            addFiles(Array.from(event.target.files || []));
            event.target.value = "";
          }}
        />
      </label>
      <p className="muted">
        Tối đa 10 ảnh, mỗi ảnh 5 MB. Kéo ảnh để sắp xếp hoặc dùng nút Trước/Sau.
      </p>
      {error && (
        <p
          className="error"
          role="alert"
        >
          {error}
        </p>
      )}
      <ol className="gallery-list">
        {images.map((image, index) => (
          <li
            className="gallery-item"
            key={image.id}
            draggable={!disabled}
            onDragStart={(event) =>
              event.dataTransfer.setData("application/x-tour-image", image.id)
            }
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => drop(event, index)}
          >
            <img
              src={image.url}
              alt={`Ảnh bộ sưu tập ${index + 1}`}
              draggable={false}
            />
            <div className="row">
              <span>Ảnh {index + 1}</span>
              <button
                type="button"
                className="secondary"
                draggable={!disabled}
                disabled={disabled}
                aria-label={`Kéo ảnh ${index + 1}`}
              >
                ↕ Kéo
              </button>
              <button
                type="button"
                className="secondary"
                aria-label={`Đưa ảnh ${index + 1} ra trước`}
                disabled={index === 0}
                onClick={() => move(index, index - 1)}
              >
                Trước
              </button>
              <button
                type="button"
                className="secondary"
                aria-label={`Đưa ảnh ${index + 1} ra sau`}
                disabled={index === images.length - 1}
                onClick={() => move(index, index + 1)}
              >
                Sau
              </button>
              <button
                type="button"
                className="secondary"
                aria-label={`Bỏ ảnh ${index + 1}`}
                onClick={() => {
                  if (image.file) {
                    URL.revokeObjectURL(image.url);
                    temporaryUrls.current.delete(image.url);
                  }
                  onChange(images.filter((item) => item.id !== image.id));
                }}
              >
                Bỏ ảnh
              </button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

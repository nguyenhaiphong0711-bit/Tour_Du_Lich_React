"use client";
import { useEffect, useRef, useState } from "react";
import { Editor } from "@tinymce/tinymce-react";
import type { Editor as TinyEditor } from "tinymce";
import { api } from "@/lib/api-client";

interface Props {
  label: string;
  name?: string;
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
}

// Dùng lại Tiny Cloud của project gốc; lưu/tải ảnh qua API mới.
const scriptUrl =
  "https://cdn.tiny.cloud/1/rijgljx4ucnbxnd0bua0bmwyynhvrpr0pmhir2pccx9jc8xe/tinymce/8/tinymce.min.js";
const editors = new Set<{ name: string; editor: TinyEditor }>();

export async function readRichTextEditors(form: HTMLFormElement) {
  const content: Record<string, string> = {};
  for (const item of editors) {
    if (form.contains(item.editor.getElement())) {
      const uploads = await item.editor.uploadImages();
      if (uploads.some((upload) => !upload.status)) {
        throw new Error(
          "Ảnh trong nội dung chưa tải lên thành công. Vui lòng thử lại."
        );
      }
      content[item.name] = item.editor.getContent();
    }
  }
  return content;
}

export default function RichTextEditor({
  label,
  name,
  value,
  onChange,
  disabled = false
}: Props) {
  const [failed, setFailed] = useState(false);
  const registered = useRef<{ name: string; editor: TinyEditor } | null>(null);
  useEffect(
    () => () => {
      if (registered.current) {
        editors.delete(registered.current);
      }
    },
    []
  );
  return (
    <div className="full document-editor">
      <span
        className={`editor-label${label.startsWith("Nội dung lịch trình") || label === "Giới thiệu tour" ? " sr-only" : ""}`}
      >
        {label}
      </span>
      {name && (
        <input
          type="hidden"
          name={name}
          value={value}
        />
      )}
      {failed ? (
        <>
          <p
            role="alert"
            className="error"
          >
            Không tải được TinyMCE. Kiểm tra kết nối Tiny Cloud rồi tải lại
            trang. Nội dung hiện tại vẫn được giữ bên dưới.
          </p>
          <textarea
            aria-label={label}
            disabled={disabled}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </>
      ) : (
        <Editor
          tinymceScriptSrc={scriptUrl}
          licenseKey={process.env.NEXT_PUBLIC_TINYMCE_LICENSE_KEY || undefined}
          value={value}
          disabled={disabled}
          onInit={(_event, editor) => {
            if (name) {
              registered.current = { name, editor };
              editors.add(registered.current);
            }
          }}
          onEditorChange={onChange}
          onScriptsLoadError={() => setFailed(true)}
          init={{
            height: 520,
            min_height: 300,
            menubar: "file edit view insert format tools table help",
            statusbar: true,
            toolbar_mode: "wrap",
            plugins:
              "charmap code codesample emoticons image link lists media preview fullscreen table searchreplace visualblocks wordcount help",
            toolbar:
              "undo redo | blocks fontfamily fontsize | bold italic underline strikethrough | forecolor backcolor | alignleft aligncenter alignright alignjustify | bullist numlist outdent indent | link image media table | charmap emoticons codesample | searchreplace removeformat | preview fullscreen code help",
            font_family_formats:
              "Times New Roman=times new roman,times;Arial=arial,helvetica,sans-serif;Calibri=calibri,arial,sans-serif;Georgia=georgia,palatino;Verdana=verdana,geneva;Courier New=courier new,courier,monospace",
            font_size_formats:
              "8pt 9pt 10pt 11pt 12pt 13pt 14pt 16pt 18pt 20pt 24pt 28pt 36pt",
            content_css: "document",
            content_style:
              "html{background:#f0f2f5}body{box-sizing:border-box;max-width:210mm;min-height:297mm;margin:16px auto;padding:20mm;background:#fff;color:#111;font-family:'Times New Roman',Times,serif;font-size:13pt;line-height:1.5;box-shadow:0 1px 6px #0002}p{margin:0 0 8pt}img{max-width:100%;height:auto}table{border-collapse:collapse;max-width:100%}td,th{padding:6px;border:1px solid #888}@media(max-width:850px){body{width:100%;margin:0;min-height:100vh;padding:20px;box-shadow:none}}",
            convert_urls: false,
            image_caption: true,
            automatic_uploads: true,
            images_upload_handler: async (blobInfo, progress) => {
              const body = new FormData();
              body.append("file", blobInfo.blob(), blobInfo.filename());
              const result = (await api("/admin/upload/image", {
                method: "POST",
                body
              })) as unknown as { location?: string };
              if (!result.location) {
                throw new Error(
                  "Không nhận được đường dẫn ảnh sau khi tải lên."
                );
              }
              progress(100);
              return result.location;
            },
            setup: (editor) => {
              editor.on("init", () => {
                editor.getBody().setAttribute("aria-label", label);
                editor.getBody().setAttribute("role", "textbox");
              });
            }
          }}
        />
      )}
    </div>
  );
}

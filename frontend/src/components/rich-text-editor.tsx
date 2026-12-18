"use client";
import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";

interface Props {
  label: string;
  name?: string;
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
}

export default function RichTextEditor({ label, name, value, onChange, disabled = false }: Props) {
  const callback = useRef(onChange);
  const [sourceMode, setSourceMode] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    callback.current = onChange;
  }, [onChange]);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit, Image, TableKit],
    content: value,
    editorProps: { attributes: { role: "textbox", "aria-label": label, "aria-multiline": "true" } },
    onUpdate: ({ editor }) => callback.current(editor.getHTML())
  });
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold") || false,
      italic: editor?.isActive("italic") || false,
      heading: editor?.isActive("heading", { level: 2 }) || false
    })
  });
  useEffect(() => {
    if(editor && editor.getHTML() !== value) {
      editor.commands.setContent(value, { emitUpdate: false });
    }
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  const getUrl = (title: string) => {
    const input = window.prompt(title);
    if(!input) {
      return null;
    }
    try {
      const url = new URL(input);
      if(url.protocol === "http:" || url.protocol === "https:") {
        setMessage("");
        return url.href;
      }
    } catch {}
    setMessage("Vui lòng nhập địa chỉ bắt đầu bằng https:// hoặc http://.");
    return null;
  };
  return <div className="full"><span className={`editor-label${label.startsWith("Nội dung lịch trình") || label === "Giới thiệu tour" ? " sr-only" : ""}`}>{label}</span>
    {name && <input type="hidden" name={name} value={value} />}
    <div className="rich-editor">
      <div role="toolbar" aria-label={`Định dạng ${label}`} className="editor-toolbar" onMouseDown={event => event.preventDefault()}>
        <button type="button" disabled={!editor || sourceMode} aria-pressed={active?.bold || false} onClick={() => editor?.chain().focus().toggleBold().run()}>Đậm</button>
        <button type="button" disabled={!editor || sourceMode} aria-pressed={active?.italic || false} onClick={() => editor?.chain().focus().toggleItalic().run()}>Nghiêng</button>
        <button type="button" disabled={!editor || sourceMode} aria-pressed={active?.heading || false} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}>Tiêu đề</button>
        <button type="button" disabled={!editor || sourceMode} onClick={() => editor?.chain().focus().toggleBulletList().run()}>Danh sách</button>
        <button type="button" disabled={!editor || sourceMode} onClick={() => {
          const href = getUrl("Địa chỉ liên kết");
          if(href) {
            editor?.chain().focus().extendMarkRange("link").setLink({ href }).run();
          }
        }}>Liên kết</button>
        <button type="button" disabled={!editor || sourceMode} onClick={() => editor?.chain().focus().unsetLink().run()}>Bỏ liên kết</button>
        <button type="button" disabled={!editor || sourceMode} onClick={() => {
          const src = getUrl("Địa chỉ ảnh");
          if(src) {
            editor?.chain().focus().setImage({ src }).run();
          }
        }}>Chèn ảnh</button>
        <button type="button" disabled={!editor || sourceMode} onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>Bảng</button>
        <button type="button" disabled={!editor || sourceMode} onClick={() => editor?.chain().focus().undo().run()}>Hoàn tác</button>
        <button type="button" aria-pressed={sourceMode} onClick={() => setSourceMode(!sourceMode)}>{sourceMode ? "Soạn thảo" : "Mã HTML"}</button>
      </div>
      {sourceMode ? <textarea className="editor-source" aria-label={`${label} - mã HTML`} value={value} onChange={event => onChange(event.target.value)} /> : <EditorContent editor={editor} />}
    </div>{message && <p role="alert" className="error">{message}</p>}
  </div>;
}

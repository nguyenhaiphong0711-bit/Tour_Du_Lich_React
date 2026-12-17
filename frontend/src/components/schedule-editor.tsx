"use client";
import type { DragEvent } from "react";
import RichTextEditor from "./rich-text-editor";

export interface ScheduleEntry {
  id: string;
  title: string;
  description: string;
}

export default function ScheduleEditor({ schedules, onChange, disabled = false }: { schedules: ScheduleEntry[]; onChange: (items: ScheduleEntry[]) => void; disabled?: boolean }) {
  const move = (from: number, to: number) => {
    if(disabled || from < 0 || to < 0 || to >= schedules.length || from === to) {
      return;
    }
    const next = [...schedules];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };
  const drop = (event: DragEvent, target: number) => {
    event.preventDefault();
    const id = event.dataTransfer.getData("application/x-tour-schedule");
    if(id) {
      move(schedules.findIndex(item => item.id === id), target);
    }
  };
  return <section><h2>Lịch trình</h2>{schedules.map((schedule, index) => <div className="panel stack" key={schedule.id}
    onDragOver={event => event.preventDefault()} onDrop={event => drop(event, index)}>
    <div className="row between"><strong>Ngày {index + 1}</strong><div className="row">
      <button type="button" className="secondary" draggable aria-label={`Kéo lịch trình ${index + 1}`} onDragStart={event => event.dataTransfer.setData("application/x-tour-schedule", schedule.id)}>↕ Kéo</button>
      <button type="button" className="secondary" aria-label={`Đưa lịch trình ${index + 1} lên`} disabled={index === 0} onClick={() => move(index, index - 1)}>Lên</button>
      <button type="button" className="secondary" aria-label={`Đưa lịch trình ${index + 1} xuống`} disabled={index === schedules.length - 1} onClick={() => move(index, index + 1)}>Xuống</button>
      <button type="button" className="secondary" onClick={() => onChange(schedules.filter(item => item.id !== schedule.id))}>Bỏ ngày này</button>
    </div></div>
    <label>Tiêu đề ngày<input value={schedule.title} maxLength={200} onChange={event => onChange(schedules.map(item => item.id === schedule.id ? { ...item, title: event.target.value } : item))} /></label>
    <RichTextEditor disabled={disabled} label={`Nội dung lịch trình ${index + 1}`} value={schedule.description} onChange={description => onChange(schedules.map(item => item.id === schedule.id ? { ...item, description } : item))} />
  </div>)}<button type="button" className="secondary" disabled={schedules.length >= 100} onClick={() => onChange([...schedules, { id: crypto.randomUUID(), title: "", description: "" }])}>Thêm ngày</button></section>;
}

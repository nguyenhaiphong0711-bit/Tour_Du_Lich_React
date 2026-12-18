"use client";
import { useState, type DragEvent } from "react";
import Icon from "./icon";
import RichTextEditor from "./rich-text-editor";

export interface ScheduleEntry {
  id: string;
  title: string;
  description: string;
}

export default function ScheduleEditor({
  schedules,
  onChange,
  disabled = false
}: {
  schedules: ScheduleEntry[];
  onChange: (items: ScheduleEntry[]) => void;
  disabled?: boolean;
}) {
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const move = (from: number, to: number) => {
    if (
      disabled ||
      from < 0 ||
      to < 0 ||
      to >= schedules.length ||
      from === to
    ) {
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
    if (id) {
      move(
        schedules.findIndex((item) => item.id === id),
        target
      );
    }
  };
  return (
    <div className="inner-group inner-schedule">
      <div className="inner-schedule-list">
        {schedules.map((schedule, index) => (
          <div
            className={`inner-schedule-item${collapsed.includes(schedule.id) ? " hidden" : ""}`}
            key={`${schedule.id}:${index}`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => drop(event, index)}
          >
            <div className="inner-schedule-head">
              <button
                type="button"
                className="inner-schedule-button inner-move"
                draggable={!disabled}
                disabled={disabled}
                aria-label={`Kéo lịch trình ${index + 1}`}
                onDragStart={(event) =>
                  event.dataTransfer.setData(
                    "application/x-tour-schedule",
                    schedule.id
                  )
                }
              >
                <Icon
                  name="menu"
                  size={17}
                />
              </button>
              <input
                aria-label="Tiêu đề ngày"
                placeholder="Ngày 1: Khởi hành và khám phá"
                value={schedule.title}
                maxLength={200}
                onChange={(event) =>
                  onChange(
                    schedules.map((item) =>
                      item.id === schedule.id
                        ? { ...item, title: event.target.value }
                        : item
                    )
                  )
                }
              />
              <button
                type="button"
                className="inner-schedule-button"
                aria-label={`Đưa lịch trình ${index + 1} lên`}
                disabled={disabled || index === 0}
                onClick={() => move(index, index - 1)}
              >
                ↑
              </button>
              <button
                type="button"
                className="inner-schedule-button"
                aria-label={`Đưa lịch trình ${index + 1} xuống`}
                disabled={disabled || index === schedules.length - 1}
                onClick={() => move(index, index + 1)}
              >
                ↓
              </button>
              <button
                type="button"
                className="inner-schedule-button inner-remove"
                disabled={disabled}
                aria-label={`Bỏ lịch trình ${index + 1}`}
                onClick={() =>
                  onChange(schedules.filter((item) => item.id !== schedule.id))
                }
              >
                <Icon
                  name="trash"
                  size={16}
                />
              </button>
              <button
                type="button"
                className="inner-schedule-button inner-more"
                aria-label={`Thu gọn hoặc mở rộng lịch trình ${index + 1}`}
                aria-expanded={!collapsed.includes(schedule.id)}
                onClick={() =>
                  setCollapsed((items) =>
                    items.includes(schedule.id)
                      ? items.filter((id) => id !== schedule.id)
                      : [...items, schedule.id]
                  )
                }
              >
                <Icon
                  name="chevron"
                  size={16}
                />
              </button>
            </div>
            <div className="inner-schedule-body">
              <RichTextEditor
                name={`schedule:${schedule.id}`}
                disabled={disabled}
                label={`Nội dung lịch trình ${index + 1}`}
                value={schedule.description}
                onChange={(description) =>
                  onChange(
                    schedules.map((item) =>
                      item.id === schedule.id ? { ...item, description } : item
                    )
                  )
                }
              />
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="inner-schedule-create"
        aria-label="Thêm ngày"
        disabled={disabled || schedules.length >= 100}
        onClick={() =>
          onChange([
            ...schedules,
            { id: crypto.randomUUID(), title: "", description: "" }
          ])
        }
      >
        + Thêm ngày trong lịch trình
      </button>
    </div>
  );
}

"use client";
import { useEffect, useRef, useState } from "react";

type Detection = { rawValue: string };
type Detector = { detect: (source: HTMLVideoElement) => Promise<Detection[]> };
type DetectorConstructor = new (options: { formats: string[] }) => Detector;

export default function QrScanner({
  onScan
}: {
  onScan: (token: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = async () => {
      try {
        const DetectorClass = (
          window as unknown as { BarcodeDetector?: DetectorConstructor }
        ).BarcodeDetector;
        if (!DetectorClass || !navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            "Trình duyệt chưa hỗ trợ quét camera. Hãy nhập mã hoặc dùng máy quét QR."
          );
        }
        const detector = new DetectorClass({ formats: ["qr_code"] });
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" }
        });
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const scan = async () => {
          if (stopped || !video.current) return;
          try {
            const results = await detector.detect(video.current);
            const token = results.find((row) =>
              /^[a-f0-9]{48}$/.test(row.rawValue)
            )?.rawValue;
            if (token) {
              onScan(token);
              setActive(false);
              return;
            }
          } catch {
            if (stopped) return;
          }
          timer = setTimeout(() => void scan(), 300);
        };
        void scan();
      } catch (error) {
        if (!stopped) {
          setError(
            error instanceof Error ? error.message : "Không mở được camera."
          );
          setActive(false);
        }
      }
    };
    void start();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [active, onScan]);
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          setError("");
          setActive(!active);
        }}
      >
        {active ? "Tắt camera" : "Quét QR bằng camera"}
      </button>
      {active && (
        <video
          ref={video}
          muted
          playsInline
          style={{ width: "100%", maxWidth: 360 }}
        />
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

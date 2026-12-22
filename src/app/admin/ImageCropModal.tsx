"use client";

import { useState, useEffect, useRef } from "react";

interface ImageCropModalProps {
  file: File | null;
  productName?: string;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}

const CROP_W = 270;
const CROP_H = 360; // 3:4 aspect ratio

export default function ImageCropModal({ file, productName, onCancel, onConfirm }: ImageCropModalProps) {
  const [imgSrc, setImgSrc] = useState<string>("");
  const [natSize, setNatSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isExporting, setIsExporting] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setImgSrc(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!file || !imgSrc) return null;

  const baseScale = natSize.w && natSize.h ? Math.max(CROP_W / natSize.w, CROP_H / natSize.h) : 1;
  const effectiveScale = baseScale * zoom;
  const dispW = natSize.w * effectiveScale;
  const dispH = natSize.h * effectiveScale;

  const clampOffset = (nx: number, ny: number, w = dispW, h = dispH) => {
    const maxX = Math.max(0, (w - CROP_W) / 2);
    const maxY = Math.max(0, (h - CROP_H) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, nx)),
      y: Math.min(maxY, Math.max(-maxY, ny)),
    };
  };

  const ratio = natSize.w && natSize.h ? natSize.w / natSize.h : 0.75;
  const ratioMismatch = natSize.w > 0 && Math.abs(ratio - 0.75) > 0.08;

  const handlePointerDown = (e: React.PointerEvent) => {
    setDragging(true);
    setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    setOffset(clampOffset(e.clientX - dragStart.x, e.clientY - dragStart.y));
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const handleZoomChange = (newZoom: number) => {
    setZoom(newZoom);
    const nextScale = baseScale * newZoom;
    setOffset((prev) => clampOffset(prev.x, prev.y, natSize.w * nextScale, natSize.h * nextScale));
  };

  const handleExport = () => {
    if (!imgRef.current || !natSize.w) return;
    setIsExporting(true);

    const outW = 900;
    const outH = 1200; // crisp 3:4 output
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setIsExporting(false);
      return;
    }

    ctx.fillStyle = "#f4f1ec";
    ctx.fillRect(0, 0, outW, outH);

    // Map viewport coordinates to source image coordinates
    const scaleToOut = outW / CROP_W;
    const drawW = dispW * scaleToOut;
    const drawH = dispH * scaleToOut;
    const drawX = (outW - drawW) / 2 + offset.x * scaleToOut;
    const drawY = (outH - drawH) / 2 + offset.y * scaleToOut;

    ctx.drawImage(imgRef.current, drawX, drawY, drawW, drawH);

    canvas.toBlob(
      (blob) => {
        setIsExporting(false);
        if (!blob) return;
        const baseName = file.name.replace(/\.[^.]+$/, "");
        const croppedFile = new File([blob], `${baseName}-3x4.jpg`, { type: "image/jpeg" });
        onConfirm(croppedFile);
      },
      "image/jpeg",
      0.92
    );
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.78)",
        backdropFilter: "blur(6px)",
        zIndex: 10080,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
      }}
    >
      <div
        style={{
          background: "var(--admin-card, #1e293b)",
          color: "var(--admin-text, #f8fafc)",
          border: "1px solid var(--admin-border, #334155)",
          borderRadius: "20px",
          width: "100%",
          maxWidth: "660px",
          padding: "1.5rem",
          boxShadow: "0 24px 60px rgba(0,0,0,0.45)",
          maxHeight: "92vh",
          overflowY: "auto",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.9rem" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: "700" }}>✂️ Crop &amp; Preview Image (3:4 Portrait)</h3>
            {productName && (
              <p style={{ margin: "2px 0 0 0", fontSize: "0.78rem", color: "var(--admin-text-muted, #94a3b8)" }}>
                Product: {productName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onCancel}
            style={{ background: "transparent", border: "none", color: "var(--admin-text-muted, #94a3b8)", fontSize: "1.2rem", cursor: "pointer" }}
          >
            ✕
          </button>
        </div>

        {/* Aspect Ratio Check Banner */}
        {natSize.w > 0 && (
          <div
            style={{
              padding: "0.65rem 0.9rem",
              borderRadius: "10px",
              marginBottom: "1rem",
              fontSize: "0.82rem",
              fontWeight: "600",
              background: ratioMismatch ? "rgba(245, 158, 11, 0.14)" : "rgba(16, 185, 129, 0.14)",
              color: ratioMismatch ? "#f59e0b" : "#10b981",
              border: `1px solid ${ratioMismatch ? "rgba(245, 158, 11, 0.4)" : "rgba(16, 185, 129, 0.4)"}`,
            }}
          >
            {ratioMismatch
              ? `⚠️ Aspect ratio मिलेन! (अहिले ${natSize.w}×${natSize.h} छ — Storefront का लागि 3:4 Portrait चाहिन्छ। तल drag/zoom गरेर मिलाउनुहोस्।)`
              : `✅ Aspect ratio मिल्यो (${natSize.w}×${natSize.h} — 3:4 Portrait)`}
          </div>
        )}

        {/* Cropper + Live Card Preview */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "1.5rem", justifyContent: "center", alignItems: "flex-start" }}>
          {/* Interactive Cropper */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.75rem" }}>
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{
                width: `${CROP_W}px`,
                height: `${CROP_H}px`,
                borderRadius: "12px",
                overflow: "hidden",
                position: "relative",
                background: "#f4f1ec",
                border: "2px solid #6366f1",
                cursor: dragging ? "grabbing" : "grab",
                touchAction: "none",
                userSelect: "none",
              }}
            >
              <img
                ref={imgRef}
                src={imgSrc}
                alt="Crop preview"
                onLoad={(e) => {
                  const target = e.currentTarget;
                  setNatSize({ w: target.naturalWidth, h: target.naturalHeight });
                }}
                draggable={false}
                style={{
                  position: "absolute",
                  left: "50%",
                  top: "50%",
                  width: `${dispW}px`,
                  height: `${dispH}px`,
                  maxWidth: "none",
                  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                  pointerEvents: "none",
                }}
              />
            </div>

            <div style={{ width: `${CROP_W}px`, display: "flex", alignItems: "center", gap: "0.6rem" }}>
              <span style={{ fontSize: "0.75rem", color: "var(--admin-text-muted, #94a3b8)" }}>Zoom</span>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => handleZoomChange(Number(e.target.value))}
                style={{ flex: 1, accentColor: "#6366f1", cursor: "pointer" }}
              />
              <span style={{ fontSize: "0.75rem", fontWeight: "600", minWidth: "34px", textAlign: "right" }}>{zoom.toFixed(1)}x</span>
            </div>
          </div>

          {/* Live Website Card Preview */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: "600", color: "var(--admin-text-muted, #94a3b8)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Website मा यस्तो देखिन्छ
            </span>
            <div style={{ width: "170px", background: "#fff", padding: "10px", borderRadius: "14px", boxShadow: "0 8px 20px rgba(0,0,0,0.12)", color: "#111" }}>
              <div style={{ width: "100%", aspectRatio: "3 / 4", borderRadius: "10px", overflow: "hidden", position: "relative", background: "#f4f1ec" }}>
                <img
                  src={imgSrc}
                  alt="Storefront card preview"
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: "50%",
                    width: `${dispW * (150 / CROP_W)}px`,
                    height: `${dispH * (150 / CROP_W)}px`,
                    maxWidth: "none",
                    transform: `translate(calc(-50% + ${offset.x * (150 / CROP_W)}px), calc(-50% + ${offset.y * (150 / CROP_W)}px))`,
                  }}
                />
              </div>
              <div style={{ textAlign: "center", marginTop: "8px" }}>
                <div style={{ fontSize: "0.72rem", fontWeight: "600", letterSpacing: "0.05em", textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {productName || "PRODUCT NAME"}
                </div>
                <div style={{ fontSize: "0.7rem", color: "#64748b", marginTop: "2px" }}>Rs. 2,800</div>
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", marginTop: "1.25rem", paddingTop: "1rem", borderTop: "1px solid var(--admin-border, #334155)" }}>
          <button
            type="button"
            onClick={onCancel}
            style={{ padding: "0.65rem 1.2rem", borderRadius: "10px", border: "1px solid var(--admin-border, #334155)", background: "transparent", color: "var(--admin-text, #f8fafc)", fontWeight: "600", fontSize: "0.85rem", cursor: "pointer" }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting || !natSize.w}
            style={{ padding: "0.65rem 1.35rem", borderRadius: "10px", border: "none", background: "#6366f1", color: "white", fontWeight: "700", fontSize: "0.85rem", cursor: isExporting ? "wait" : "pointer" }}
          >
            {isExporting ? "Processing..." : "✓ Crop & Use Image"}
          </button>
        </div>
      </div>
    </div>
  );
}

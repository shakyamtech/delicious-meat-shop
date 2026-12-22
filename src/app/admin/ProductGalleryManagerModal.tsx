"use client";

import { useState, useEffect } from "react";
import { extractGalleryFromProduct } from "@/lib/productGallery";
import ImageCropModal from "./ImageCropModal";

interface GalleryItem {
  id: string;
  previewUrl: string;
  existingUrl?: string;
  file?: File;
}

interface ProductGalleryManagerModalProps {
  product: any;
  onClose: () => void;
  onSaved: () => void;
}

export default function ProductGalleryManagerModal({
  product,
  onClose,
  onSaved,
}: ProductGalleryManagerModalProps) {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [mainIndex, setMainIndex] = useState<number>(0);
  const [cropQueue, setCropQueue] = useState<File[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!product) return;
    const { gallery, mainImage } = extractGalleryFromProduct(product);
    const initial: GalleryItem[] = gallery
      .filter((u) => u && u !== "/placeholder.svg")
      .map((url, idx) => ({
        id: `existing-${idx}-${url}`,
        previewUrl: url,
        existingUrl: url,
      }));
    setItems(initial);
    const mIdx = initial.findIndex((i) => i.existingUrl === mainImage);
    setMainIndex(mIdx >= 0 ? mIdx : 0);
  }, [product]);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    setCropQueue((prev) => [...prev, ...files]);
  };

  const handleCroppedFile = (croppedFile: File) => {
    const previewUrl = URL.createObjectURL(croppedFile);
    setItems((prev) => [
      ...prev,
      {
        id: `new-${Date.now()}-${Math.random()}`,
        previewUrl,
        file: croppedFile,
      },
    ]);
    setCropQueue((prev) => prev.slice(1));
  };

  const handleCancelCrop = () => {
    setCropQueue((prev) => prev.slice(1));
  };

  const handleRemove = (idx: number) => {
    setItems((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (mainIndex === idx) setMainIndex(0);
      else if (mainIndex > idx) setMainIndex(mainIndex - 1);
      return next;
    });
  };

  const handleSave = async () => {
    if (items.length === 0) {
      alert("Please keep or upload at least 1 product image.");
      return;
    }

    setIsSaving(true);
    try {
      const formData = new FormData();
      formData.append("id", product.id.toString());
      formData.append("mainImageIndex", mainIndex.toString());

      const orderTokens: string[] = [];
      let newFileCounter = 0;

      items.forEach((item) => {
        if (item.existingUrl) {
          orderTokens.push(`existing:${item.existingUrl}`);
        } else if (item.file) {
          formData.append("images", item.file);
          orderTokens.push(`new:${newFileCounter}`);
          newFileCounter++;
        }
      });

      formData.append("galleryOrder", JSON.stringify(orderTokens));

      const res = await fetch("/api/products", {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        alert("Product gallery updated!");
        onSaved();
        onClose();
      } else {
        const data = await res.json();
        alert("Failed to update gallery: " + (data.error || "Unknown error"));
      }
    } catch (err) {
      console.error(err);
      alert("Error saving product gallery.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(15, 23, 42, 0.72)",
          backdropFilter: "blur(5px)",
          zIndex: 10060,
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
            maxWidth: "700px",
            padding: "1.5rem",
            boxShadow: "0 24px 60px rgba(0,0,0,0.4)",
            maxHeight: "90vh",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "700" }}>
                📸 Product Photos &amp; Views — {product.name}
              </h3>
              <p style={{ margin: "3px 0 0 0", fontSize: "0.78rem", color: "var(--admin-text-muted, #94a3b8)" }}>
                जति वटा चाहिन्छ त्यति फोटो थप्नुहोस्। <strong>⭐ Main Image</strong> छानिएको फोटो वेबसाइटको card मा मुख्य रूपमा देखिन्छ।
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{ background: "transparent", border: "none", color: "var(--admin-text-muted)", fontSize: "1.2rem", cursor: "pointer" }}
            >
              ✕
            </button>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "0.5rem 0" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(145px, 1fr))", gap: "0.9rem" }}>
              {items.map((item, idx) => {
                const isMain = idx === mainIndex;
                return (
                  <div
                    key={item.id}
                    style={{
                      borderRadius: "12px",
                      border: isMain ? "2px solid #6366f1" : "1px solid var(--admin-border)",
                      background: "var(--admin-bg)",
                      overflow: "hidden",
                      display: "flex",
                      flexDirection: "column",
                      position: "relative",
                      boxShadow: isMain ? "0 0 0 3px rgba(99, 102, 241, 0.2)" : "none",
                    }}
                  >
                    <div style={{ width: "100%", aspectRatio: "3 / 4", position: "relative", background: "#f4f1ec" }}>
                      <img
                        src={item.previewUrl}
                        alt={`View ${idx + 1}`}
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                      {isMain && (
                        <span
                          style={{
                            position: "absolute",
                            top: "6px",
                            left: "6px",
                            background: "#6366f1",
                            color: "white",
                            fontSize: "0.65rem",
                            fontWeight: "700",
                            padding: "2px 7px",
                            borderRadius: "999px",
                            boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
                          }}
                        >
                          ⭐ MAIN
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemove(idx)}
                        title="Remove photo"
                        style={{
                          position: "absolute",
                          top: "6px",
                          right: "6px",
                          background: "rgba(239, 68, 68, 0.9)",
                          color: "white",
                          border: "none",
                          borderRadius: "50%",
                          width: "22px",
                          height: "22px",
                          fontSize: "0.7rem",
                          fontWeight: "700",
                          cursor: "pointer",
                        }}
                      >
                        ✕
                      </button>
                    </div>
                    <div style={{ padding: "0.45rem" }}>
                      {isMain ? (
                        <div style={{ fontSize: "0.7rem", fontWeight: "700", color: "#6366f1", textAlign: "center" }}>
                          Website Cover
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setMainIndex(idx)}
                          style={{
                            width: "100%",
                            padding: "0.35rem",
                            borderRadius: "6px",
                            border: "1px solid var(--admin-border)",
                            background: "var(--admin-card)",
                            color: "var(--admin-text)",
                            fontSize: "0.7rem",
                            fontWeight: "600",
                            cursor: "pointer",
                          }}
                        >
                          Set as Main
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Add More Photos Tile */}
              <label
                style={{
                  aspectRatio: "3 / 4",
                  borderRadius: "12px",
                  border: "2px dashed var(--admin-border)",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.4rem",
                  cursor: "pointer",
                  color: "var(--admin-text-muted)",
                  background: "rgba(99, 102, 241, 0.04)",
                  textAlign: "center",
                  padding: "0.75rem",
                }}
              >
                <span style={{ fontSize: "1.6rem" }}>➕</span>
                <span style={{ fontSize: "0.78rem", fontWeight: "600" }}>Add Photos</span>
                <span style={{ fontSize: "0.66rem" }}>Multiple allowed</span>
                <input type="file" accept="image/*" multiple style={{ display: "none" }} onChange={handleFilesSelected} />
              </label>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginTop: "1rem",
              paddingTop: "1rem",
              borderTop: "1px solid var(--admin-border)",
            }}
          >
            <span style={{ fontSize: "0.78rem", color: "var(--admin-text-muted)" }}>
              Total Views: <strong>{items.length}</strong>
            </span>
            <div style={{ display: "flex", gap: "0.75rem" }}>
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: "0.65rem 1.1rem",
                  borderRadius: "10px",
                  border: "1px solid var(--admin-border)",
                  background: "transparent",
                  color: "var(--admin-text)",
                  fontWeight: "600",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                style={{
                  padding: "0.65rem 1.35rem",
                  borderRadius: "10px",
                  border: "none",
                  background: "#6366f1",
                  color: "white",
                  fontWeight: "700",
                  fontSize: "0.85rem",
                  cursor: isSaving ? "wait" : "pointer",
                }}
              >
                {isSaving ? "Saving..." : "💾 Save Gallery"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {cropQueue.length > 0 && (
        <ImageCropModal
          file={cropQueue[0]}
          productName={product.name}
          onCancel={handleCancelCrop}
          onConfirm={handleCroppedFile}
        />
      )}
    </>
  );
}

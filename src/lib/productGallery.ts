export interface ParsedProductMedia {
  cleanDescription: string;
  mainImage: string;
  gallery: string[];
}

const GALLERY_REGEX = /\[GALLERY:(\[[^\]]*\])\]/g;

export function extractGalleryFromProduct(product: { image?: string; description?: string } | null | undefined): ParsedProductMedia {
  const rawDesc = product?.description || "";
  const mainImage = product?.image || "/placeholder.svg";

  let parsedUrls: string[] = [];
  const match = rawDesc.match(/\[GALLERY:(\[[^\]]*\])\]/);
  if (match && match[1]) {
    try {
      const arr = JSON.parse(match[1]);
      if (Array.isArray(arr)) {
        parsedUrls = arr.filter((u) => typeof u === "string" && u.trim().length > 0);
      }
    } catch {
      parsedUrls = [];
    }
  }

  // Strip [GALLERY:...] and [HIDDEN] when displaying clean description to customers
  const cleanDescription = rawDesc
    .replace(GALLERY_REGEX, "")
    .replace(/\[HIDDEN\]/g, "")
    .trim();

  // Ensure mainImage is always first and unique in gallery
  const uniqueGallery: string[] = [];
  if (mainImage && mainImage !== "/placeholder.svg") {
    uniqueGallery.push(mainImage);
  }
  for (const url of parsedUrls) {
    if (!uniqueGallery.includes(url)) {
      uniqueGallery.push(url);
    }
  }
  if (uniqueGallery.length === 0) {
    uniqueGallery.push(mainImage);
  }

  return {
    cleanDescription,
    mainImage,
    gallery: uniqueGallery,
  };
}

export function embedGalleryInDescription(rawDescription: string, galleryUrls: string[]): string {
  const base = (rawDescription || "").replace(GALLERY_REGEX, "").trim();
  const cleanUrls = Array.from(new Set(galleryUrls.filter((u) => typeof u === "string" && u.trim().length > 0 && u !== "/placeholder.svg")));
  if (cleanUrls.length === 0) return base;
  return base ? `${base}\n[GALLERY:${JSON.stringify(cleanUrls)}]` : `[GALLERY:${JSON.stringify(cleanUrls)}]`;
}

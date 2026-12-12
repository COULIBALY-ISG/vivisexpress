export type StorageImageSize = 320 | 640 | 960;

const STORAGE_OBJECT_PATH = "/storage/v1/object/public/";
const STORAGE_RENDER_PATH = "/storage/v1/render/image/public/";

export function getStorageImageUrl(source: string, width: StorageImageSize): string | null {
  try {
    const url = new URL(source);
    if (!url.pathname.includes(STORAGE_OBJECT_PATH)) return null;
    url.pathname = url.pathname.replace(STORAGE_OBJECT_PATH, STORAGE_RENDER_PATH);
    url.searchParams.set("width", String(width));
    url.searchParams.set("quality", "72");
    url.searchParams.set("format", "origin");
    return url.toString();
  } catch {
    return null;
  }
}

export function getStorageImageSrcSet(source: string): string | undefined {
  const candidates = ([320, 640, 960] as const)
    .map((width) => {
      const url = getStorageImageUrl(source, width);
      return url ? `${url} ${width}w` : null;
    })
    .filter((candidate): candidate is string => candidate !== null);
  return candidates.length ? candidates.join(", ") : undefined;
}

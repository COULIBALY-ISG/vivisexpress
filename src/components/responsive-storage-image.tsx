import { useState, type ImgHTMLAttributes } from "react";
import { getStorageImageSrcSet, getStorageImageUrl } from "@/lib/storage-image";

type ResponsiveStorageImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet"> & {
  src: string;
  sizes?: string;
};

export function ResponsiveStorageImage({ src, sizes = "(max-width: 640px) 100vw, 640px", onError, ...props }: ResponsiveStorageImageProps) {
  const [fallbackSource, setFallbackSource] = useState<string | null>(null);
  const useOriginal = fallbackSource === src;
  const srcSet = useOriginal ? undefined : getStorageImageSrcSet(src);
  const fallback = getStorageImageUrl(src, 640);

  return (
    <img
      {...props}
      decoding={props.decoding ?? "async"}
      src={useOriginal ? src : fallback ?? src}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      onError={(event) => {
        if (srcSet && !useOriginal) {
          setFallbackSource(src);
          return;
        }
        onError?.(event);
      }}
    />
  );
}

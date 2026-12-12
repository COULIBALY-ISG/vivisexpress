import { describe, expect, it } from "vitest";
import { getStorageImageSrcSet, getStorageImageUrl } from "@/lib/storage-image";

describe("responsive Supabase Storage image URLs", () => {
  it("builds width-specific render URLs and preserves existing query parameters", () => {
    const source = "https://project.supabase.co/storage/v1/object/public/restaurant_photos/menu/garba.jpg?download=1";
    const optimized = getStorageImageUrl(source, 640);

    expect(optimized).toContain("/storage/v1/render/image/public/restaurant_photos/menu/garba.jpg");
    expect(optimized).toContain("width=640");
    expect(optimized).toContain("quality=72");
    expect(optimized).toContain("download=1");
  });

  it("does not rewrite non-Supabase or non-public image URLs", () => {
    expect(getStorageImageUrl("https://images.example.test/meal.jpg", 320)).toBeNull();
    expect(getStorageImageUrl("https://project.supabase.co/storage/v1/object/sign/menu/meal.jpg", 320)).toBeNull();
  });

  it("offers responsive candidates only for transformable Storage images", () => {
    const srcSet = getStorageImageSrcSet("https://project.supabase.co/storage/v1/object/public/menu/meal.jpg");
    expect(srcSet).toContain("320w");
    expect(srcSet).toContain("640w");
    expect(srcSet).toContain("960w");
    expect(getStorageImageSrcSet("https://images.example.test/meal.jpg")).toBeUndefined();
  });
});

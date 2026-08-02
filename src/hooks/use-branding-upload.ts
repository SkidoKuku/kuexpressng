import { useServerFn } from "@tanstack/react-start";
import { adminUploadBrandingImage } from "@/lib/uploads.functions";

const ACCEPTED = /^image\/(png|jpe?g|webp|svg\+xml)$/i;

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.readAsDataURL(file);
  });
}

/** Uploads branding images through the server (bucket is auto-created if missing). */
export function useBrandingUpload() {
  const upload = useServerFn(adminUploadBrandingImage);

  return async function uploadBrandingImage(
    bucket: "site-assets" | "banners",
    folder: string,
    file: File,
  ): Promise<string> {
    if (!ACCEPTED.test(file.type)) throw new Error("PNG, JPG, WebP or SVG only");
    if (file.size > 8 * 1024 * 1024) throw new Error("Image must be under 8MB");
    const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
    const dataBase64 = await toBase64(file);
    const res = await upload({ data: { bucket, folder, ext, contentType: file.type, dataBase64 } });
    return res.url;
  };
}

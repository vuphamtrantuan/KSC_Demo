import { readFile, stat } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { isImagesRefFile } from "@/lib/imagesRef";

const ROOT = path.join(process.cwd(), "data", "images_ref");

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

/**
 * GET /api/images-ref/:file — serve demo screenshots from data/images_ref (not DB).
 */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ file: string }> },
) {
  const { file: raw } = await ctx.params;
  const file = decodeURIComponent(raw || "").replace(/^\/+/, "");
  if (!file || file.includes("..") || file.includes("/") || file.includes("\\")) {
    return NextResponse.json({ error: "Invalid file" }, { status: 400 });
  }
  if (!isImagesRefFile(file) && !/^[A-Za-z0-9_.-]+\.(png|jpe?g|webp|gif)$/i.test(file)) {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }

  const abs = path.join(ROOT, file);
  if (!abs.startsWith(ROOT)) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  try {
    await stat(abs);
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const buf = await readFile(abs);
  const ext = path.extname(file).toLowerCase();
  return new NextResponse(buf, {
    headers: {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "public, max-age=86400, immutable",
    },
  });
}

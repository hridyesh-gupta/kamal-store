import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { uploadToR2, isR2Configured } from "@/lib/r2";
import { signUploadReceipt } from "@/lib/upload-receipt";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

// Receives a (already-cropped) image from the admin and stores it in R2,
// returning the public URL. Admin-only.
export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Image uploads are not configured (missing R2 settings)." },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    if (!ALLOWED.includes(file.type)) {
      return NextResponse.json(
        { error: "Only JPG, PNG, WebP, GIF or AVIF images are allowed" },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image must be 10MB or smaller" },
        { status: 400 }
      );
    }

    const { url } = await uploadToR2(file, file.name, file.type);
    // The receipt lets the editor have this file deleted again if it is never
    // saved. See src/lib/upload-receipt.ts.
    return NextResponse.json({ url, receipt: signUploadReceipt(url) });
  } catch (error) {
    console.error("Image upload error:", error);
    return NextResponse.json(
      { error: "Upload failed. Please try again." },
      { status: 500 }
    );
  }
}

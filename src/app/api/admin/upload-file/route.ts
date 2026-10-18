import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { uploadToR2, isR2Configured } from "@/lib/r2";
import { signUploadReceipt } from "@/lib/upload-receipt";

// Cloud Run caps inbound request bodies around 32 MB, so proxied uploads are
// limited accordingly. Larger deliverables would need a direct-to-R2 flow.
const MAX_BYTES = 30 * 1024 * 1024; // 30 MB

// Uploads a downloadable product file (any type) to R2 and returns its public
// URL. The URL is only ever handed to buyers via a tokenized download link.
export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Uploads are not configured (missing R2 settings)." },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "File must be 30MB or smaller (larger uploads coming soon)." },
        { status: 400 }
      );
    }

    const { url } = await uploadToR2(
      file,
      file.name || "file",
      file.type || "application/octet-stream"
    );
    return NextResponse.json({
      url,
      name: file.name,
      size: file.size,
      // Lets the editor have this file deleted again if it is never saved.
      receipt: signUploadReceipt(url),
    });
  } catch (error) {
    console.error("File upload error:", error);
    return NextResponse.json(
      { error: "Upload failed. Please try again." },
      { status: 500 }
    );
  }
}

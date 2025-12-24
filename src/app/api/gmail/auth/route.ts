import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getAuthUrl } from "@/lib/google-auth";

export async function GET() {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Use userId as state to verify on callback
  const authUrl = getAuthUrl(userId);

  return NextResponse.redirect(authUrl);
}

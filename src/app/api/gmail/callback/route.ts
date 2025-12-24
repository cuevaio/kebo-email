import { auth } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { db, users } from "@/db";
import { encrypt } from "@/lib/encryption";
import { setupGmailWatch } from "@/lib/gmail";
import { getTokensFromCode } from "@/lib/google-auth";

export async function GET(request: NextRequest) {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.redirect(
      new URL("/sign-in", process.env.NEXT_PUBLIC_APP_URL),
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  if (error) {
    console.error("OAuth error:", error);
    return NextResponse.redirect(
      new URL("/dashboard?error=oauth_denied", process.env.NEXT_PUBLIC_APP_URL),
    );
  }

  if (!code) {
    return NextResponse.redirect(
      new URL("/dashboard?error=no_code", process.env.NEXT_PUBLIC_APP_URL),
    );
  }

  // Verify state matches the current user
  if (state !== userId) {
    return NextResponse.redirect(
      new URL(
        "/dashboard?error=invalid_state",
        process.env.NEXT_PUBLIC_APP_URL,
      ),
    );
  }

  try {
    // Exchange code for tokens
    const tokens = await getTokensFromCode(code);

    if (!tokens.access_token || !tokens.refresh_token) {
      throw new Error("Missing tokens from OAuth response");
    }

    // Setup Gmail watch to receive push notifications
    const watchResult = await setupGmailWatch(
      tokens.access_token,
      tokens.refresh_token,
    );

    // Encrypt tokens before storing
    const encryptedAccessToken = encrypt(tokens.access_token);
    const encryptedRefreshToken = encrypt(tokens.refresh_token);

    // Store tokens in database
    await db
      .update(users)
      .set({
        gmailAccessToken: encryptedAccessToken,
        gmailRefreshToken: encryptedRefreshToken,
        gmailTokenExpiry: tokens.expiry_date
          ? new Date(tokens.expiry_date)
          : null,
        gmailHistoryId: watchResult.historyId,
        gmailWatchExpiry: new Date(Number(watchResult.expiration)),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));

    return NextResponse.redirect(
      new URL(
        "/dashboard?success=gmail_connected",
        process.env.NEXT_PUBLIC_APP_URL,
      ),
    );
  } catch (err) {
    console.error("Error in Gmail callback:", err);
    return NextResponse.redirect(
      new URL(
        "/dashboard?error=connection_failed",
        process.env.NEXT_PUBLIC_APP_URL,
      ),
    );
  }
}

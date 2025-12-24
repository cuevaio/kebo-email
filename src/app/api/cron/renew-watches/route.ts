import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, users } from "@/db";
import { decrypt, encrypt } from "@/lib/encryption";
import { setupGmailWatch } from "@/lib/gmail";
import { refreshAccessToken } from "@/lib/google-auth";

// Vercel Cron - runs daily at midnight
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Verify this is a Vercel cron request
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Find users with Gmail connected and watch expiring within 2 days
    const twoDaysFromNow = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);

    const usersToRenew = await db.query.users.findMany({
      where: sql`gmail_access_token IS NOT NULL 
        AND gmail_watch_expiry IS NOT NULL 
        AND gmail_watch_expiry < ${twoDaysFromNow}`,
    });

    console.log(`Found ${usersToRenew.length} users with expiring watches`);

    const results = [];

    for (const user of usersToRenew) {
      try {
        if (!user.gmailAccessToken || !user.gmailRefreshToken) {
          continue;
        }

        // Decrypt tokens
        const refreshToken = decrypt(user.gmailRefreshToken);

        // Refresh access token first
        const newCredentials = await refreshAccessToken(refreshToken);
        if (!newCredentials.access_token) {
          throw new Error("Failed to refresh access token");
        }

        // Setup new watch
        const watchResult = await setupGmailWatch(
          newCredentials.access_token,
          refreshToken,
        );

        // Update user
        await db
          .update(users)
          .set({
            gmailAccessToken: encrypt(newCredentials.access_token),
            gmailTokenExpiry: newCredentials.expiry_date
              ? new Date(newCredentials.expiry_date)
              : null,
            gmailWatchExpiry: new Date(Number(watchResult.expiration)),
            updatedAt: new Date(),
          })
          .where(sql`id = ${user.id}`);

        results.push({ userId: user.id, status: "renewed" });
        console.log(`Renewed watch for user ${user.id}`);
      } catch (error) {
        console.error(`Failed to renew watch for user ${user.id}:`, error);
        results.push({
          userId: user.id,
          status: "failed",
          error: String(error),
        });
      }
    }

    return NextResponse.json({
      success: true,
      processed: results.length,
      results,
    });
  } catch (error) {
    console.error("Error in renew-watches cron:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

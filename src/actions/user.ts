"use server";

import { auth, currentUser } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";

export async function ensureUserExists() {
  const { userId } = await auth();
  const user = await currentUser();

  if (!userId || !user) {
    throw new Error("Unauthorized");
  }

  const email = user.emailAddresses[0]?.emailAddress;
  if (!email) {
    throw new Error("No email found for user");
  }

  // Check if user exists
  const existingUser = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });

  if (!existingUser) {
    // Create user
    await db.insert(users).values({
      id: userId,
      email,
    });
  } else if (existingUser.email !== email) {
    // Update email if changed
    await db
      .update(users)
      .set({ email, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  return { userId, email };
}

export async function getUserGmailStatus() {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });

  if (!user) {
    return { connected: false };
  }

  return {
    connected: !!user.gmailAccessToken,
    email: user.email,
    watchExpiry: user.gmailWatchExpiry,
  };
}

export async function disconnectGmail() {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  await db
    .update(users)
    .set({
      gmailAccessToken: null,
      gmailRefreshToken: null,
      gmailTokenExpiry: null,
      gmailHistoryId: null,
      gmailWatchExpiry: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));

  return { success: true };
}

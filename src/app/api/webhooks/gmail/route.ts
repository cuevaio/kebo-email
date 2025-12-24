import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { db, expenses, processedEmails, users } from "@/db";
import { decrypt, encrypt } from "@/lib/encryption";
import { parseExpenseFromEmail } from "@/lib/expense-parser";
import {
  ensureValidAccessToken,
  getHistory,
  getMessage,
  isExpenseRelated,
} from "@/lib/gmail";

interface PubSubMessage {
  message: {
    data: string; // base64 encoded
    messageId: string;
    publishTime: string;
  };
  subscription: string;
}

interface GmailNotification {
  emailAddress: string;
  historyId: string;
}

export async function POST(request: NextRequest) {
  try {
    const body: PubSubMessage = await request.json();

    // Decode the Pub/Sub message
    const data = Buffer.from(body.message.data, "base64").toString("utf-8");
    const notification: GmailNotification = JSON.parse(data);

    console.log(
      `Received Gmail notification for ${notification.emailAddress}, historyId: ${notification.historyId}`,
    );

    // Find user by email
    const user = await db.query.users.findFirst({
      where: eq(users.email, notification.emailAddress),
    });

    if (!user || !user.gmailAccessToken || !user.gmailRefreshToken) {
      console.log(
        `User not found or not connected: ${notification.emailAddress}`,
      );
      // Acknowledge the message to prevent redelivery
      return NextResponse.json({ success: true });
    }

    // Decrypt tokens
    const accessToken = decrypt(user.gmailAccessToken);
    const refreshToken = decrypt(user.gmailRefreshToken);

    // Ensure access token is valid
    const { accessToken: validAccessToken, newExpiry } =
      await ensureValidAccessToken(
        accessToken,
        refreshToken,
        user.gmailTokenExpiry,
      );

    // Update tokens if refreshed
    if (newExpiry) {
      await db
        .update(users)
        .set({
          gmailAccessToken: encrypt(validAccessToken),
          gmailTokenExpiry: newExpiry,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id));
    }

    // Get history since last processed
    const startHistoryId = user.gmailHistoryId || notification.historyId;
    const history = await getHistory(
      validAccessToken,
      refreshToken,
      startHistoryId,
    );

    console.log(`Found ${history.messages.length} new messages`);

    // Process each new message
    for (const msg of history.messages) {
      // Check if already processed
      const existing = await db.query.processedEmails.findFirst({
        where: eq(processedEmails.gmailMessageId, msg.id),
      });

      if (existing) {
        console.log(`Message ${msg.id} already processed, skipping`);
        continue;
      }

      // Fetch full message
      const message = await getMessage(validAccessToken, refreshToken, msg.id);
      if (!message) {
        console.log(`Could not fetch message ${msg.id}`);
        continue;
      }

      // Check if expense-related based on keywords
      if (!isExpenseRelated(message)) {
        // Mark as processed but no expense
        await db.insert(processedEmails).values({
          userId: user.id,
          gmailMessageId: message.id,
          subject: message.subject,
          from: message.from,
          hadExpense: false,
        });
        console.log(`Message ${msg.id} not expense-related, skipping`);
        continue;
      }

      // Parse with AI
      console.log(`Parsing expense from message ${msg.id}: ${message.subject}`);
      const expenseData = await parseExpenseFromEmail(message);

      // Mark as processed
      await db.insert(processedEmails).values({
        userId: user.id,
        gmailMessageId: message.id,
        subject: message.subject,
        from: message.from,
        hadExpense: expenseData.isExpense,
      });

      // If valid expense, save it
      if (
        expenseData.isExpense &&
        expenseData.amount &&
        expenseData.confidence >= 0.5
      ) {
        await db.insert(expenses).values({
          userId: user.id,
          amount: expenseData.amount.toString(),
          currency: expenseData.currency || "USD",
          description:
            expenseData.description || message.subject.substring(0, 255),
          category: expenseData.category || "other",
          merchant: expenseData.merchant,
          date: expenseData.date || new Date().toISOString().split("T")[0],
          source: "gmail",
          gmailMessageId: message.id,
          rawEmailSnippet: message.snippet.substring(0, 500),
        });

        console.log(
          `Saved expense: ${expenseData.merchant} - ${expenseData.amount} ${expenseData.currency}`,
        );
      }
    }

    // Update user's history ID
    await db
      .update(users)
      .set({
        gmailHistoryId: history.nextHistoryId,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error processing Gmail webhook:", error);
    // Return 200 to acknowledge, log error for investigation
    // Returning error would cause Pub/Sub to retry
    return NextResponse.json({ success: false, error: "Processing failed" });
  }
}

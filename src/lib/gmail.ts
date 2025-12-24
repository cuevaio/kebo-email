import type { gmail_v1 } from "googleapis";
import { google } from "googleapis";
import { createAuthenticatedClient, refreshAccessToken } from "./google-auth";

// Keywords to filter expense-related emails
export const EXPENSE_KEYWORDS = [
  "receipt",
  "invoice",
  "payment",
  "order confirmation",
  "purchase",
  "transaction",
  "billing",
  "charged",
  "paid",
  "total",
];

// Common expense sender domains
export const EXPENSE_SENDERS = [
  "uber.com",
  "lyft.com",
  "amazon.com",
  "doordash.com",
  "grubhub.com",
  "ubereats.com",
  "instacart.com",
  "postmates.com",
  "seamless.com",
  "airbnb.com",
  "booking.com",
  "expedia.com",
  "delta.com",
  "united.com",
  "southwest.com",
  "apple.com",
  "google.com",
  "netflix.com",
  "spotify.com",
  "shopify.com",
];

export interface GmailMessage {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
  body: string;
}

export interface WatchResult {
  historyId: string;
  expiration: string;
}

export interface HistoryResult {
  messages: Array<{ id: string; threadId: string }>;
  nextHistoryId: string;
}

/**
 * Setup Gmail watch to receive push notifications via Pub/Sub
 */
export async function setupGmailWatch(
  accessToken: string,
  refreshToken: string,
): Promise<WatchResult> {
  const auth = createAuthenticatedClient(accessToken, refreshToken);
  const gmail = google.gmail({ version: "v1", auth });

  const response = await gmail.users.watch({
    userId: "me",
    requestBody: {
      topicName: `projects/${process.env.GOOGLE_CLOUD_PROJECT_ID}/topics/${process.env.PUBSUB_TOPIC_NAME}`,
      labelIds: ["INBOX"],
    },
  });

  return {
    historyId: response.data.historyId!,
    expiration: response.data.expiration!,
  };
}

/**
 * Stop Gmail watch for a user
 */
export async function stopGmailWatch(
  accessToken: string,
  refreshToken: string,
): Promise<void> {
  const auth = createAuthenticatedClient(accessToken, refreshToken);
  const gmail = google.gmail({ version: "v1", auth });

  await gmail.users.stop({ userId: "me" });
}

/**
 * Get history of changes since a given historyId
 */
export async function getHistory(
  accessToken: string,
  refreshToken: string,
  startHistoryId: string,
): Promise<HistoryResult> {
  const auth = createAuthenticatedClient(accessToken, refreshToken);
  const gmail = google.gmail({ version: "v1", auth });

  const messages: Array<{ id: string; threadId: string }> = [];
  let pageToken: string | undefined;
  let latestHistoryId = startHistoryId;

  do {
    const response = await gmail.users.history.list({
      userId: "me",
      startHistoryId,
      historyTypes: ["messageAdded"],
      pageToken,
    });

    if (response.data.history) {
      for (const item of response.data.history) {
        if (item.messagesAdded) {
          for (const msg of item.messagesAdded) {
            if (msg.message?.id && msg.message?.threadId) {
              messages.push({
                id: msg.message.id,
                threadId: msg.message.threadId,
              });
            }
          }
        }
      }
    }

    latestHistoryId = response.data.historyId || latestHistoryId;
    pageToken = response.data.nextPageToken || undefined;
  } while (pageToken);

  return {
    messages,
    nextHistoryId: latestHistoryId,
  };
}

/**
 * Get a full message by ID
 */
export async function getMessage(
  accessToken: string,
  refreshToken: string,
  messageId: string,
): Promise<GmailMessage | null> {
  const auth = createAuthenticatedClient(accessToken, refreshToken);
  const gmail = google.gmail({ version: "v1", auth });

  try {
    const response = await gmail.users.messages.get({
      userId: "me",
      id: messageId,
      format: "full",
    });

    const message = response.data;
    const headers = message.payload?.headers || [];

    const getHeader = (name: string): string => {
      const header = headers.find(
        (h) => h.name?.toLowerCase() === name.toLowerCase(),
      );
      return header?.value || "";
    };

    // Extract body text
    const body = extractBody(message.payload);

    return {
      id: message.id!,
      threadId: message.threadId!,
      subject: getHeader("Subject"),
      from: getHeader("From"),
      to: getHeader("To"),
      date: getHeader("Date"),
      snippet: message.snippet || "",
      body,
    };
  } catch (error) {
    console.error(`Error fetching message ${messageId}:`, error);
    return null;
  }
}

/**
 * Extract plain text body from message payload
 */
function extractBody(payload: gmail_v1.Schema$MessagePart | undefined): string {
  if (!payload) return "";

  // Check for plain text body directly
  if (payload.mimeType === "text/plain" && payload.body?.data) {
    return Buffer.from(payload.body.data, "base64").toString("utf-8");
  }

  // Check for HTML body as fallback
  if (payload.mimeType === "text/html" && payload.body?.data) {
    const html = Buffer.from(payload.body.data, "base64").toString("utf-8");
    // Simple HTML to text conversion
    return html
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Recursively check parts
  if (payload.parts) {
    for (const part of payload.parts) {
      const body = extractBody(part);
      if (body) return body;
    }
  }

  return "";
}

/**
 * Check if a message is likely expense-related
 */
export function isExpenseRelated(message: GmailMessage): boolean {
  const subject = message.subject.toLowerCase();
  const from = message.from.toLowerCase();
  const body = message.body.toLowerCase();
  const snippet = message.snippet.toLowerCase();

  // Check sender domain
  const senderMatch = EXPENSE_SENDERS.some((sender) => from.includes(sender));
  if (senderMatch) return true;

  // Check keywords in subject and body
  const content = `${subject} ${body} ${snippet}`;
  const keywordMatch = EXPENSE_KEYWORDS.some((keyword) =>
    content.includes(keyword.toLowerCase()),
  );

  return keywordMatch;
}

/**
 * Search for recent messages (for backup polling)
 */
export async function searchRecentMessages(
  accessToken: string,
  refreshToken: string,
  hoursAgo: number = 4,
): Promise<Array<{ id: string; threadId: string }>> {
  const auth = createAuthenticatedClient(accessToken, refreshToken);
  const gmail = google.gmail({ version: "v1", auth });

  const messages: Array<{ id: string; threadId: string }> = [];
  let pageToken: string | undefined;

  do {
    const response = await gmail.users.messages.list({
      userId: "me",
      q: `newer_than:${hoursAgo}h`,
      maxResults: 100,
      pageToken,
    });

    if (response.data.messages) {
      for (const msg of response.data.messages) {
        if (msg.id && msg.threadId) {
          messages.push({ id: msg.id, threadId: msg.threadId });
        }
      }
    }

    pageToken = response.data.nextPageToken || undefined;
  } while (pageToken);

  return messages;
}

/**
 * Refresh tokens if needed and return valid access token
 */
export async function ensureValidAccessToken(
  accessToken: string,
  refreshToken: string,
  expiryDate: Date | null,
): Promise<{ accessToken: string; newExpiry: Date | null }> {
  // If no expiry date or token is still valid (with 5 min buffer)
  if (expiryDate && expiryDate.getTime() > Date.now() + 5 * 60 * 1000) {
    return { accessToken, newExpiry: null };
  }

  // Refresh the token
  const credentials = await refreshAccessToken(refreshToken);

  return {
    accessToken: credentials.access_token!,
    newExpiry: credentials.expiry_date
      ? new Date(credentials.expiry_date)
      : null,
  };
}

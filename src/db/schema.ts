import {
  boolean,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
  date,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(), // Clerk user ID
  email: text("email").notNull(),

  // Gmail OAuth tokens (encrypted)
  gmailAccessToken: text("gmail_access_token"),
  gmailRefreshToken: text("gmail_refresh_token"),
  gmailTokenExpiry: timestamp("gmail_token_expiry"),

  // Gmail watch state
  gmailHistoryId: text("gmail_history_id"),
  gmailWatchExpiry: timestamp("gmail_watch_expiry"),

  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const expenses = pgTable("expenses", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  currency: text("currency").default("USD").notNull(),
  description: text("description").notNull(),
  category: text("category"), // food, transport, shopping, entertainment, utilities, travel, other
  merchant: text("merchant"),
  date: date("date").notNull(),

  source: text("source").notNull(), // 'manual' | 'gmail'
  gmailMessageId: text("gmail_message_id").unique(),
  rawEmailSnippet: text("raw_email_snippet"),

  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const processedEmails = pgTable("processed_emails", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  gmailMessageId: text("gmail_message_id").notNull().unique(),
  subject: text("subject"),
  from: text("from"),
  processedAt: timestamp("processed_at").defaultNow().notNull(),
  hadExpense: boolean("had_expense").default(false),
  errorMessage: text("error_message"),
});

// Types
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Expense = typeof expenses.$inferSelect;
export type NewExpense = typeof expenses.$inferInsert;
export type ProcessedEmail = typeof processedEmails.$inferSelect;
export type NewProcessedEmail = typeof processedEmails.$inferInsert;

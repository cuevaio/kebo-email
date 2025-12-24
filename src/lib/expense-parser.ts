import { generateText, Output } from "ai";
import { z } from "zod";
import type { GmailMessage } from "./gmail";

// Schema for expense extraction
const expenseSchema = z.object({
  isExpense: z
    .boolean()
    .describe("Whether this email contains expense/purchase information"),
  amount: z.number().optional().describe("The expense amount as a number"),
  currency: z
    .string()
    .optional()
    .describe("Currency code (USD, EUR, etc.) - default to USD if unclear"),
  merchant: z.string().optional().describe("The merchant or company name"),
  category: z
    .enum([
      "food",
      "transport",
      "shopping",
      "entertainment",
      "utilities",
      "travel",
      "subscription",
      "other",
    ])
    .optional()
    .describe("Category of the expense"),
  description: z
    .string()
    .optional()
    .describe("Brief description of the purchase"),
  date: z
    .string()
    .optional()
    .describe("Date of the transaction in YYYY-MM-DD format"),
  confidence: z
    .number()
    .min(0)
    .max(1)
    .describe("Confidence level of the extraction (0-1)"),
});

export type ExpenseExtractionResult = z.infer<typeof expenseSchema>;

const SYSTEM_PROMPT = `You are an expense extraction assistant. Your job is to analyze emails and extract expense/purchase information.

Rules:
1. Only extract if the email clearly contains a receipt, invoice, order confirmation, or payment notification
2. Do not extract from promotional emails, newsletters, or marketing content
3. Look for specific amounts, merchants, and transaction details
4. If the email is a receipt/confirmation but you can't find a clear amount, still mark isExpense as true with the info you can extract
5. For subscriptions, extract the recurring amount
6. Always try to identify the merchant name from the sender or email content
7. Categorize appropriately based on the merchant and content
8. Set confidence based on how clear the expense information is`;

export async function parseExpenseFromEmail(
  email: GmailMessage,
): Promise<ExpenseExtractionResult> {
  const emailContent = `
From: ${email.from}
Subject: ${email.subject}
Date: ${email.date}

${email.body.substring(0, 4000)}
`.trim();

  try {
    const result = await generateText({
      model: "anthropic/claude-haiku-4.5",
      output: Output.object({
        name: "ExpenseExtraction",
        description: "Extracted expense information from an email",
        schema: expenseSchema,
      }),
      system: SYSTEM_PROMPT,
      prompt: `Extract expense information from this email:\n\n${emailContent}`,
    });

    return result.output;
  } catch (error) {
    console.error("Error parsing expense from email:", error);

    // Return a safe default on error
    return {
      isExpense: false,
      confidence: 0,
    };
  }
}

/**
 * Parse multiple emails in batch (useful for polling/backup sync)
 */
export async function parseExpensesFromEmails(
  emails: GmailMessage[],
): Promise<Map<string, ExpenseExtractionResult>> {
  const results = new Map<string, ExpenseExtractionResult>();

  // Process in parallel with concurrency limit
  const batchSize = 5;
  for (let i = 0; i < emails.length; i += batchSize) {
    const batch = emails.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(async (email) => {
        const result = await parseExpenseFromEmail(email);
        return { id: email.id, result };
      }),
    );

    for (const { id, result } of batchResults) {
      results.set(id, result);
    }
  }

  return results;
}

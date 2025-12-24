"use server";

import { auth } from "@clerk/nextjs/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, expenses, type Expense } from "@/db";

export interface CreateExpenseInput {
  amount: number;
  currency?: string;
  description: string;
  category?: string;
  merchant?: string;
  date: string; // YYYY-MM-DD
}

export async function createExpense(input: CreateExpenseInput) {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const expense = await db
    .insert(expenses)
    .values({
      userId,
      amount: input.amount.toString(),
      currency: input.currency || "USD",
      description: input.description,
      category: input.category || "other",
      merchant: input.merchant,
      date: input.date,
      source: "manual",
    })
    .returning();

  revalidatePath("/dashboard");
  return expense[0];
}

export async function getExpenses(
  page: number = 1,
  limit: number = 20,
): Promise<{ expenses: Expense[]; total: number; pages: number }> {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const offset = (page - 1) * limit;

  const [expenseList, countResult] = await Promise.all([
    db
      .select()
      .from(expenses)
      .where(eq(expenses.userId, userId))
      .orderBy(desc(expenses.date), desc(expenses.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)` })
      .from(expenses)
      .where(eq(expenses.userId, userId)),
  ]);

  const total = Number(countResult[0].count);
  const pages = Math.ceil(total / limit);

  return {
    expenses: expenseList,
    total,
    pages,
  };
}

export async function deleteExpense(id: string) {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  await db
    .delete(expenses)
    .where(and(eq(expenses.id, id), eq(expenses.userId, userId)));

  revalidatePath("/dashboard");
}

export async function getExpenseStats() {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfMonthStr = startOfMonth.toISOString().split("T")[0];

  const [totalResult, monthlyResult, categoryResult] = await Promise.all([
    // Total all time
    db
      .select({
        total: sql<number>`COALESCE(SUM(CAST(amount AS DECIMAL)), 0)`,
        count: sql<number>`COUNT(*)`,
      })
      .from(expenses)
      .where(eq(expenses.userId, userId)),

    // This month
    db
      .select({
        total: sql<number>`COALESCE(SUM(CAST(amount AS DECIMAL)), 0)`,
        count: sql<number>`COUNT(*)`,
      })
      .from(expenses)
      .where(and(eq(expenses.userId, userId), sql`date >= ${startOfMonthStr}`)),

    // By category this month
    db
      .select({
        category: expenses.category,
        total: sql<number>`COALESCE(SUM(CAST(amount AS DECIMAL)), 0)`,
        count: sql<number>`COUNT(*)`,
      })
      .from(expenses)
      .where(and(eq(expenses.userId, userId), sql`date >= ${startOfMonthStr}`))
      .groupBy(expenses.category),
  ]);

  return {
    allTime: {
      total: Number(totalResult[0].total),
      count: Number(totalResult[0].count),
    },
    thisMonth: {
      total: Number(monthlyResult[0].total),
      count: Number(monthlyResult[0].count),
    },
    byCategory: categoryResult.map((r) => ({
      category: r.category || "other",
      total: Number(r.total),
      count: Number(r.count),
    })),
  };
}

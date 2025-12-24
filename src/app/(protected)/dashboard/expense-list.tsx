"use client";

import Link from "next/link";
import { useTransition } from "react";
import { deleteExpense } from "@/actions/expenses";
import type { Expense } from "@/db";

interface ExpenseListProps {
  expenses: Expense[];
  currentPage: number;
  totalPages: number;
}

export function ExpenseList({
  expenses,
  currentPage,
  totalPages,
}: ExpenseListProps) {
  const [isPending, startTransition] = useTransition();

  const handleDelete = (id: string) => {
    if (!confirm("Are you sure you want to delete this expense?")) return;

    startTransition(async () => {
      await deleteExpense(id);
    });
  };

  if (expenses.length === 0) {
    return (
      <div className="px-6 py-12 text-center text-zinc-500 dark:text-zinc-400">
        <p>No expenses yet.</p>
        <p className="mt-1 text-sm">
          Add an expense manually or connect Gmail to track automatically.
        </p>
      </div>
    );
  }

  return (
    <div className={isPending ? "opacity-50" : ""}>
      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <th className="px-6 py-3 font-medium">Date</th>
              <th className="px-6 py-3 font-medium">Merchant</th>
              <th className="px-6 py-3 font-medium">Description</th>
              <th className="px-6 py-3 font-medium">Category</th>
              <th className="px-6 py-3 font-medium text-right">Amount</th>
              <th className="px-6 py-3 font-medium">Source</th>
              <th className="px-6 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {expenses.map((expense) => (
              <tr
                key={expense.id}
                className="border-b border-zinc-100 last:border-0 dark:border-zinc-800"
              >
                <td className="px-6 py-4 text-sm text-zinc-900 dark:text-zinc-100">
                  {new Date(expense.date).toLocaleDateString()}
                </td>
                <td className="px-6 py-4 text-sm text-zinc-900 dark:text-zinc-100">
                  {expense.merchant || "-"}
                </td>
                <td className="max-w-xs truncate px-6 py-4 text-sm text-zinc-600 dark:text-zinc-400">
                  {expense.description}
                </td>
                <td className="px-6 py-4">
                  <span className="inline-flex rounded-full bg-zinc-100 px-2 py-1 text-xs capitalize text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    {expense.category || "other"}
                  </span>
                </td>
                <td className="px-6 py-4 text-right text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {expense.currency === "USD" ? "$" : expense.currency}{" "}
                  {Number(expense.amount).toFixed(2)}
                </td>
                <td className="px-6 py-4 text-sm">
                  {expense.source === "gmail" ? (
                    <span title="From Gmail">📧</span>
                  ) : (
                    <span title="Manual entry">✏️</span>
                  )}
                </td>
                <td className="px-6 py-4">
                  <button
                    type="button"
                    onClick={() => handleDelete(expense.id)}
                    className="text-sm text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-300"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Page {currentPage} of {totalPages}
          </p>
          <div className="flex gap-2">
            {currentPage > 1 && (
              <Link
                href={`/dashboard?page=${currentPage - 1}`}
                className="rounded-lg border border-zinc-300 px-3 py-1 text-sm text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Previous
              </Link>
            )}
            {currentPage < totalPages && (
              <Link
                href={`/dashboard?page=${currentPage + 1}`}
                className="rounded-lg border border-zinc-300 px-3 py-1 text-sm text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Next
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

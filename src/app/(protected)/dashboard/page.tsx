import { UserButton } from "@clerk/nextjs";
import { getExpenses, getExpenseStats } from "@/actions/expenses";
import { ensureUserExists, getUserGmailStatus } from "@/actions/user";
import { AddExpenseForm } from "./add-expense-form";
import { ExpenseList } from "./expense-list";
import { GmailConnectButton } from "./gmail-connect-button";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; success?: string; error?: string }>;
}) {
  const params = await searchParams;

  // Ensure user exists in DB
  await ensureUserExists();

  const [gmailStatus, expensesData, stats] = await Promise.all([
    getUserGmailStatus(),
    getExpenses(Number(params.page) || 1, 10),
    getExpenseStats(),
  ]);

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      {/* Header */}
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
            Kebo Email
          </h1>
          <UserButton />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        {/* Notifications */}
        {params.success === "gmail_connected" && (
          <div className="mb-6 rounded-lg bg-green-50 p-4 text-green-800 dark:bg-green-900/20 dark:text-green-200">
            Gmail connected successfully! Your expense emails will now be
            tracked automatically.
          </div>
        )}
        {params.error && (
          <div className="mb-6 rounded-lg bg-red-50 p-4 text-red-800 dark:bg-red-900/20 dark:text-red-200">
            {params.error === "oauth_denied" && "Gmail connection was denied."}
            {params.error === "connection_failed" &&
              "Failed to connect Gmail. Please try again."}
            {params.error === "no_code" && "Invalid OAuth response."}
            {params.error === "invalid_state" && "Invalid OAuth state."}
          </div>
        )}

        {/* Gmail Connection Status */}
        <section className="mb-8 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-100">
                Gmail Integration
              </h2>
              {gmailStatus.connected ? (
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  Connected as {gmailStatus.email}
                  {gmailStatus.watchExpiry && (
                    <span className="ml-2 text-zinc-500">
                      (Active until{" "}
                      {new Date(gmailStatus.watchExpiry).toLocaleDateString()})
                    </span>
                  )}
                </p>
              ) : (
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  Connect your Gmail to automatically track expenses from
                  receipts and invoices.
                </p>
              )}
            </div>
            <GmailConnectButton connected={gmailStatus.connected} />
          </div>
        </section>

        {/* Stats */}
        <section className="mb-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              This Month
            </p>
            <p className="mt-2 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
              ${stats.thisMonth.total.toFixed(2)}
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              {stats.thisMonth.count} expenses
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">All Time</p>
            <p className="mt-2 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
              ${stats.allTime.total.toFixed(2)}
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              {stats.allTime.count} expenses
            </p>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Top Category
            </p>
            {stats.byCategory.length > 0 ? (
              <>
                <p className="mt-2 text-2xl font-semibold capitalize text-zinc-900 dark:text-zinc-100">
                  {stats.byCategory.sort((a, b) => b.total - a.total)[0]
                    ?.category || "N/A"}
                </p>
                <p className="mt-1 text-sm text-zinc-500">
                  $
                  {stats.byCategory
                    .sort((a, b) => b.total - a.total)[0]
                    ?.total.toFixed(2) || "0.00"}
                </p>
              </>
            ) : (
              <p className="mt-2 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                N/A
              </p>
            )}
          </div>
        </section>

        {/* Expenses List */}
        <section className="rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
            <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-100">
              Expenses
            </h2>
            <AddExpenseForm />
          </div>
          <ExpenseList
            expenses={expensesData.expenses}
            currentPage={Number(params.page) || 1}
            totalPages={expensesData.pages}
          />
        </section>
      </main>
    </div>
  );
}

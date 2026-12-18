/**
 * Shared dynamic schedule & daily interest helpers for Collections,
 * CollectionDetailPage, and PendingDuesPage.
 *
 * Uses each loan's actual saved daily_interest_amount, start_date, due_date,
 * and recorded collections without hardcoding sample values or double-counting.
 */

function parseUtcDate(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function formatUtcDate(date) {
  return date.toISOString().slice(0, 10);
}

function addUtcDays(date, days) {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

/**
 * Returns the daily due/interest amount to display for a loan in Collections.
 * Uses the saved daily_interest_amount when present.
 */
export function getLoanDailyDue(doc) {
  const outstanding = Number(
    doc.total_outstanding ??
      Math.max(
        0,
        Number(doc.principal_amount || 0) +
          Number(doc.profit_amount || 0) -
          Number(doc.principal_collected || 0) -
          Number(doc.profit_collected || 0),
      ),
  );
  if (outstanding <= 0 || doc.status === 'closed') return 0;

  const savedDaily = Number(doc.daily_interest_amount || 0);
  if (savedDaily > 0) return savedDaily;

  const principal = Number(doc.principal_amount || 0);
  const profit = Number(doc.profit_amount || 0);
  const totalPayable = principal + profit;

  let totalDays = 30;
  if (doc.start_date && doc.due_date) {
    const start = parseUtcDate(doc.start_date);
    const due = parseUtcDate(doc.due_date);
    totalDays = Math.max(1, Math.round((due - start) / 86400000));
  }

  if (doc.profit_type === 'daily') {
    return principal / totalDays + profit;
  }
  if (doc.profit_type === 'monthly') {
    return principal / totalDays + profit / 30;
  }
  return totalPayable / totalDays;
}

/**
 * Generates dynamic schedule rows for a finance document.
 * - When daily_interest_amount > 0: generates 1 daily interest row per day
 *   from (start_date + 1 day) through due_date inclusive (or 1 row if
 *   start_date === due_date, or 30 days if no due_date), allocating recorded
 *   profit_collected FIFO so partial payments and statuses (PAID / PARTIAL /
 *   OVERDUE / PENDING) never double-count.
 * - Legacy fallback (no daily_interest_amount): preserves the 10-installment
 *   schedule across totalPayable.
 */
export function buildLoanSchedule(doc, collections = [], todayStr = new Date().toISOString().slice(0, 10)) {
  const dailyInterest = Number(doc.daily_interest_amount || 0);
  const startStr = doc.start_date || todayStr;
  const start = parseUtcDate(startStr);

  if (dailyInterest > 0) {
    const end = doc.due_date ? parseUtcDate(doc.due_date) : addUtcDays(start, 30);
    const diffDays = Math.round((end - start) / 86400000);
    const count = Math.max(1, diffDays);
    const firstDueOffset = diffDays <= 0 ? 0 : 1;

    const totalProfitPaid =
      collections.length > 0
        ? collections.reduce((s, c) => s + Number(c.profit_collected || 0), 0)
        : Number(doc.profit_collected || 0);

    let remainingPaid = totalProfitPaid;
    const rows = [];

    for (let i = 0; i < count; i++) {
      const dueDate = formatUtcDate(addUtcDays(start, firstDueOffset + i));
      const paidForThis = Math.min(dailyInterest, Math.max(0, remainingPaid));
      remainingPaid = Math.max(0, remainingPaid - paidForThis);
      const balance = Math.max(0, dailyInterest - paidForThis);

      let status = 'PENDING';
      if (balance <= 0.01) {
        status = 'PAID';
      } else if (dueDate < todayStr) {
        status = 'OVERDUE';
      } else if (paidForThis > 0) {
        status = 'PARTIAL';
      }

      rows.push({
        no: i + 1,
        dueDate,
        installment: dailyInterest,
        paid: paidForThis,
        balance,
        status,
        isInterestSchedule: true,
      });
    }

    return rows;
  }

  // Legacy schedule when daily_interest_amount is not set
  const totalPayable = Number(doc.principal_amount || 0) + Number(doc.profit_amount || 0);
  const totalPaid =
    collections.length > 0
      ? collections.reduce((s, c) => s + Number(c.principal_collected || 0) + Number(c.profit_collected || 0), 0)
      : Number(doc.principal_collected || 0) + Number(doc.profit_collected || 0);
  const count = 10;
  const perDue = totalPayable / count;
  const end = doc.due_date ? parseUtcDate(doc.due_date) : addUtcDays(start, 30);
  const stepDays = Math.max(1, Math.round((end - start) / (86400000 * count)));

  let remainingPaid = totalPaid;
  const rows = [];
  for (let i = 0; i < count; i++) {
    const dueDate = formatUtcDate(addUtcDays(start, stepDays * (i + 1)));
    const paidForThis = Math.min(perDue, Math.max(0, remainingPaid));
    remainingPaid = Math.max(0, remainingPaid - paidForThis);
    const balance = Math.max(0, perDue - paidForThis);

    let status = 'PENDING';
    if (balance <= 0.01) status = 'PAID';
    else if (dueDate < todayStr) status = 'OVERDUE';
    else if (paidForThis > 0) status = 'PARTIAL';

    rows.push({
      no: i + 1,
      dueDate,
      installment: perDue,
      paid: paidForThis,
      balance,
      status,
      isInterestSchedule: false,
    });
  }
  return rows;
}

/**
 * Returns the unpaid daily interest amount applicable for a specific collectionDate.
 * Looks up the matching schedule date if present; otherwise uses the next unpaid
 * schedule due up to collectionDate (capped by profit_outstanding).
 */
export function getUnpaidInterestForDate(doc, collections, collectionDate) {
  const dailyInterest = Number(doc.daily_interest_amount || 0);
  if (dailyInterest <= 0) return 0;

  const profitOutstanding = Math.max(
    0,
    Number(doc.profit_amount || 0) - Number(doc.profit_collected || 0),
  );
  if (profitOutstanding <= 0) return 0;

  const schedule = buildLoanSchedule(doc, collections, collectionDate);
  const exactRow = schedule.find((r) => r.dueDate === collectionDate);
  if (exactRow) {
    return Math.min(profitOutstanding, exactRow.balance);
  }

  const nextUnpaid = schedule.find((r) => r.balance > 0.01 && r.dueDate <= collectionDate) || schedule.find((r) => r.balance > 0.01);
  return nextUnpaid ? Math.min(profitOutstanding, nextUnpaid.balance) : 0;
}

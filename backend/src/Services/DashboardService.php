<?php

declare(strict_types=1);

namespace App\Services;

use App\Database\DatabaseConnection;
use App\Support\Money;
use PDO;

/**
 * Part 12: Dashboard. Every figure here is a live aggregate computed
 * fresh on every request directly from the same tables every business
 * module writes to - never a cached/denormalized counter - so "All values
 * must come from actual database records" holds structurally, not just
 * by convention.
 *
 * Phase 4 redesign - the primary summary cards are framed around
 * distribution/collection terminology instead of raw principal/profit
 * labels, with deliberate, documented calculation rules (there is no
 * installment/EMI schedule table in this app's data model, so "scheduled
 * but not yet collected" is necessarily derived from something else - see
 * each figure's comment for exactly what and why):
 *
 *  - total_distributed:   SUM(principal_amount) across all finance
 *                          documents - the full principal handed out at
 *                          loan creation (disbursement is instantaneous
 *                          in this app, there is no partial-distribution
 *                          concept, so this is both the "billed" and the
 *                          "actual disbursed" figure at once).
 *  - total_collection:    SUM(principal_collected + profit_collected)
 *                          across all collections - actual cash received,
 *                          never the scheduled/billed amount.
 *  - total_received:      total_collection + total_income. "Received"
 *                          reads as the broader, cash-basis "money that
 *                          came IN to the business" figure, distinct from
 *                          "Collection" (loan repayments specifically) -
 *                          this app's only other incoming-money category
 *                          is income_entries (rent, fees, etc.), so that
 *                          is what's added.
 *  - pending_collection:   the outstanding balance (principal + profit)
 *                          of documents whose due_date has already
 *                          passed - due_date is the only "schedule" this
 *                          app's data model has, so "scheduled collection
 *                          not yet collected" is read as "overdue
 *                          outstanding" specifically, not the broader
 *                          total_outstanding figure (which also includes
 *                          not-yet-due balances - those aren't "pending"
 *                          in the sense of being late, just not yet due).
 *  - total_outstanding:    principal_outstanding + profit_outstanding -
 *                          unchanged from before, the full remaining
 *                          recoverable balance regardless of due date.
 *  - total_profit:         SUM(profit_collected), i.e. profit actually
 *                          realized through collection so far - NOT
 *                          SUM(profit_amount) (the billed/expected profit
 *                          across all loans, which includes profit never
 *                          yet collected and so not yet "earned" in any
 *                          cash sense). This mirrows the ReportService's
 *                          own profit_loss report, which already
 *                          recognizes "Profit Collected" as the revenue
 *                          line, not the billed profit total.
 *  - todays_distribution / todays_profit: the same today/collected
 *                          framing as the totals above, scoped to today's
 *                          date.
 *
 * The pre-existing principal/profit-labeled figures (total_principal,
 * principal_collected, profit_collected, principal_outstanding,
 * profit_outstanding) are kept in the response alongside the new ones,
 * unchanged - nothing that already read them (charts, other screens)
 * breaks, and total_profit's new meaning is additive, not a silent
 * reinterpretation of an existing key.
 */
final class DashboardService
{
    public function __construct(private readonly DatabaseConnection $connection)
    {
    }

    /** @return array<string,mixed> */
    public function summary(?string $from = null, ?string $to = null): array
    {
        $pdo = $this->connection->pdo();
        $from = $this->normalizeDate($from);
        $to = $this->normalizeDate($to);

        // Overall portfolio balances (always independent of selected date range)
        $totalCustomers = (int) $pdo->query('SELECT COUNT(*) FROM customers WHERE deleted_at IS NULL')->fetchColumn();
        $overallPrincipal = $this->sum($pdo, 'SELECT COALESCE(SUM(principal_amount), 0) FROM finance_documents WHERE deleted_at IS NULL');
        $overallProfitBilled = $this->sum($pdo, 'SELECT COALESCE(SUM(profit_amount), 0) FROM finance_documents WHERE deleted_at IS NULL');
        $overallPrincipalCollected = $this->sum($pdo, 'SELECT COALESCE(SUM(principal_collected), 0) FROM collections WHERE deleted_at IS NULL');
        $overallProfitCollected = $this->sum($pdo, 'SELECT COALESCE(SUM(profit_collected), 0) FROM collections WHERE deleted_at IS NULL');
        $principalOutstanding = $overallPrincipal - $overallPrincipalCollected;
        $profitOutstanding = $overallProfitBilled - $overallProfitCollected;

        // Period-based activity metrics (scoped to $from..$to when provided; identical to overall on All Time)
        [$finWhere, $finParams] = $this->dateFilter('start_date', $from, $to, 'fin');
        [$colWhere, $colParams] = $this->dateFilter('collection_date', $from, $to, 'col');
        [$incWhere, $incParams] = $this->dateFilter('entry_date', $from, $to, 'inc');
        [$expWhere, $expParams] = $this->dateFilter('entry_date', $from, $to, 'exp');

        $totalPrincipal = $this->sum($pdo, "SELECT COALESCE(SUM(principal_amount), 0) FROM finance_documents WHERE deleted_at IS NULL{$finWhere}", $finParams);
        $totalProfitBilled = $this->sum($pdo, "SELECT COALESCE(SUM(profit_amount), 0) FROM finance_documents WHERE deleted_at IS NULL{$finWhere}", $finParams);
        $principalCollected = $this->sum($pdo, "SELECT COALESCE(SUM(principal_collected), 0) FROM collections WHERE deleted_at IS NULL{$colWhere}", $colParams);
        $profitCollected = $this->sum($pdo, "SELECT COALESCE(SUM(profit_collected), 0) FROM collections WHERE deleted_at IS NULL{$colWhere}", $colParams);
        $totalCollection = $principalCollected + $profitCollected;

        $today = gmdate('Y-m-d');
        $monthStart = gmdate('Y-m-01');
        $todaysCollection = $this->sum($pdo, 'SELECT COALESCE(SUM(principal_collected + profit_collected), 0) FROM collections WHERE deleted_at IS NULL AND collection_date = :d', ['d' => $today]);
        $monthlyCollection = $this->sum($pdo, 'SELECT COALESCE(SUM(principal_collected + profit_collected), 0) FROM collections WHERE deleted_at IS NULL AND collection_date >= :d', ['d' => $monthStart]);
        $todaysDistribution = $this->sum($pdo, 'SELECT COALESCE(SUM(principal_amount), 0) FROM finance_documents WHERE deleted_at IS NULL AND start_date = :d', ['d' => $today]);
        $todaysProfit = $this->sum($pdo, 'SELECT COALESCE(SUM(profit_collected), 0) FROM collections WHERE deleted_at IS NULL AND collection_date = :d', ['d' => $today]);

        $cashInHand = $this->sum($pdo, "SELECT COALESCE(SUM(CASE WHEN transaction_type = 'receipt' THEN amount ELSE -amount END), 0) FROM cash_transactions");
        $bankRows = $pdo->query("SELECT account_name, current_balance FROM bank_accounts WHERE status = 'active' ORDER BY account_name ASC")->fetchAll();

        $totalIncome = $this->sum($pdo, "SELECT COALESCE(SUM(amount), 0) FROM income_entries WHERE deleted_at IS NULL{$incWhere}", $incParams);
        $totalExpense = $this->sum($pdo, "SELECT COALESCE(SUM(amount), 0) FROM expense_entries WHERE deleted_at IS NULL{$expWhere}", $expParams);
        $totalReceived = $totalCollection + $totalIncome;

        $pendingCollection = $this->pendingCollection($pdo, $today);

        $availableLands = (int) $pdo->query("SELECT COUNT(*) FROM lands WHERE deleted_at IS NULL AND status = 'available'")->fetchColumn();
        $soldLands = (int) $pdo->query("SELECT COUNT(*) FROM lands WHERE deleted_at IS NULL AND status = 'sold'")->fetchColumn();

        return [
            'total_customers' => $totalCustomers,
            // Phase 4 primary cards.
            'total_received' => Money::toDecimalString($totalReceived),
            'total_distributed' => Money::toDecimalString($totalPrincipal),
            'total_collection' => Money::toDecimalString($totalCollection),
            'pending_collection' => Money::toDecimalString($pendingCollection),
            'total_outstanding' => Money::toDecimalString($principalOutstanding + $profitOutstanding),
            'total_profit' => Money::toDecimalString($profitCollected),
            'todays_collection' => Money::toDecimalString($todaysCollection),
            'todays_distribution' => Money::toDecimalString($todaysDistribution),
            'todays_profit' => Money::toDecimalString($todaysProfit),

            // Pre-existing figures, unchanged - still used by other
            // screens/charts below.
            'total_principal' => Money::toDecimalString($totalPrincipal),
            'principal_collected' => Money::toDecimalString($principalCollected),
            'principal_outstanding' => Money::toDecimalString($principalOutstanding),
            'total_profit_billed' => Money::toDecimalString($totalProfitBilled),
            'profit_collected' => Money::toDecimalString($profitCollected),
            'profit_outstanding' => Money::toDecimalString($profitOutstanding),
            'monthly_collection' => Money::toDecimalString($monthlyCollection),
            'cash_in_hand' => Money::toDecimalString($cashInHand),
            'banks' => array_map(static fn (array $b) => ['name' => $b['account_name'], 'balance' => Money::toDecimalString((int) $b['current_balance'])], $bankRows),
            'total_income' => Money::toDecimalString($totalIncome),
            'total_expense' => Money::toDecimalString($totalExpense),
            'available_lands' => $availableLands,
            'sold_lands' => $soldLands,
            'charts' => [
                'daily_collection' => $this->dailyCollectionSeries($pdo, 14, $from, $to),
                'monthly_collection' => $this->monthlyCollectionSeries($pdo, 12, $from, $to),
                'income_vs_expense' => $this->incomeVsExpenseSeries($pdo, 6, $from, $to),
                'profit_summary' => [
                    ['label' => 'Collected', 'value' => Money::toDecimalString($profitCollected)],
                    ['label' => 'Outstanding', 'value' => Money::toDecimalString($profitOutstanding)],
                ],
                'outstanding_summary' => [
                    ['label' => 'Principal Outstanding', 'value' => Money::toDecimalString($principalOutstanding)],
                    ['label' => 'Profit Outstanding', 'value' => Money::toDecimalString($profitOutstanding)],
                ],
            ],
        ];
    }

    /**
     * "Scheduled collection amount not yet collected" - read as the
     * outstanding balance of documents whose due_date has already
     * passed, since due_date is the only schedule concept this app's
     * data model has. Mirrors ReportService's 'overdue' finance report
     * computation exactly, so the dashboard card and the Overdue Loans
     * report always agree.
     */
    private function pendingCollection(PDO $pdo, string $today): int
    {
        $stmt = $pdo->prepare(
            "SELECT f.principal_amount, f.profit_amount,
                    COALESCE((SELECT SUM(principal_collected) FROM collections WHERE finance_document_id = f.id AND deleted_at IS NULL), 0) AS principal_collected,
                    COALESCE((SELECT SUM(profit_collected) FROM collections WHERE finance_document_id = f.id AND deleted_at IS NULL), 0) AS profit_collected
             FROM finance_documents f
             WHERE f.deleted_at IS NULL AND f.due_date IS NOT NULL AND f.due_date != '' AND f.due_date < :today"
        );
        $stmt->execute(['today' => $today]);

        $pending = 0;
        foreach ($stmt->fetchAll() as $row) {
            $outstanding = ((int) $row['principal_amount'] - (int) $row['principal_collected']) + ((int) $row['profit_amount'] - (int) $row['profit_collected']);
            if ($outstanding > 0) {
                $pending += $outstanding;
            }
        }

        return $pending;
    }

    /** @return list<array{label:string,value:string}> */
    private function dailyCollectionSeries(PDO $pdo, int $days, ?string $from = null, ?string $to = null): array
    {
        if ($from === null && $to === null) {
            $rangeStart = gmdate('Y-m-d', strtotime("-{$days} days"));
            $stmt = $pdo->prepare('SELECT collection_date, SUM(principal_collected + profit_collected) AS total FROM collections WHERE deleted_at IS NULL AND collection_date >= :from GROUP BY collection_date');
            $stmt->execute(['from' => $rangeStart]);
            $byDate = [];
            foreach ($stmt->fetchAll() as $row) {
                $byDate[$row['collection_date']] = (int) $row['total'];
            }

            $series = [];
            for ($i = $days - 1; $i >= 0; $i--) {
                $date = gmdate('Y-m-d', strtotime("-{$i} days"));
                $series[] = ['label' => $date, 'value' => Money::toDecimalString($byDate[$date] ?? 0)];
            }

            return $series;
        }

        $effectiveTo = $to ?? gmdate('Y-m-d');
        $effectiveFrom = $from ?? gmdate('Y-m-d', strtotime($effectiveTo . " -{$days} days"));
        $stmt = $pdo->prepare('SELECT collection_date, SUM(principal_collected + profit_collected) AS total FROM collections WHERE deleted_at IS NULL AND collection_date >= :from AND collection_date <= :to GROUP BY collection_date ORDER BY collection_date ASC');
        $stmt->execute(['from' => $effectiveFrom, 'to' => $effectiveTo]);
        $byDate = [];
        foreach ($stmt->fetchAll() as $row) {
            $byDate[$row['collection_date']] = (int) $row['total'];
        }

        $startTs = strtotime($effectiveFrom);
        $endTs = strtotime($effectiveTo);
        if ($startTs === false || $endTs === false || $startTs > $endTs) {
            return [];
        }

        $series = [];
        for ($ts = $startTs; $ts <= $endTs && count($series) < 62; $ts = strtotime('+1 day', $ts)) {
            $date = gmdate('Y-m-d', $ts);
            $series[] = ['label' => $date, 'value' => Money::toDecimalString($byDate[$date] ?? 0)];
        }

        return $series;
    }

    /** @return list<array{label:string,value:string}> */
    private function monthlyCollectionSeries(PDO $pdo, int $months, ?string $from = null, ?string $to = null): array
    {
        if ($from === null && $to === null) {
            $rangeStart = gmdate('Y-m-01', strtotime(($months - 1) . ' months ago'));
            $stmt = $pdo->prepare('SELECT collection_date, principal_collected, profit_collected FROM collections WHERE deleted_at IS NULL AND collection_date >= :from');
            $stmt->execute(['from' => $rangeStart]);

            $byMonth = [];
            foreach ($stmt->fetchAll() as $row) {
                $month = substr((string) $row['collection_date'], 0, 7);
                $byMonth[$month] = ($byMonth[$month] ?? 0) + (int) $row['principal_collected'] + (int) $row['profit_collected'];
            }

            $series = [];
            for ($i = $months - 1; $i >= 0; $i--) {
                $month = gmdate('Y-m', strtotime("{$i} months ago"));
                $series[] = ['label' => $month, 'value' => Money::toDecimalString($byMonth[$month] ?? 0)];
            }

            return $series;
        }

        [$colWhere, $colParams] = $this->dateFilter('collection_date', $from, $to, 'mcol');
        $stmt = $pdo->prepare("SELECT collection_date, principal_collected, profit_collected FROM collections WHERE deleted_at IS NULL{$colWhere}");
        $stmt->execute($colParams);

        $byMonth = [];
        foreach ($stmt->fetchAll() as $row) {
            $month = substr((string) $row['collection_date'], 0, 7);
            $byMonth[$month] = ($byMonth[$month] ?? 0) + (int) $row['principal_collected'] + (int) $row['profit_collected'];
        }

        return $this->buildMonthSeries($byMonth, $from, $to, $months);
    }

    /** @return list<array{label:string,income:string,expense:string}> */
    private function incomeVsExpenseSeries(PDO $pdo, int $months, ?string $from = null, ?string $to = null): array
    {
        if ($from === null && $to === null) {
            $rangeStart = gmdate('Y-m-01', strtotime(($months - 1) . ' months ago'));

            $incomeByMonth = $this->monthlyTotals($pdo, 'income_entries', 'entry_date', 'amount', $rangeStart);
            $expenseByMonth = $this->monthlyTotals($pdo, 'expense_entries', 'entry_date', 'amount', $rangeStart);

            $series = [];
            for ($i = $months - 1; $i >= 0; $i--) {
                $month = gmdate('Y-m', strtotime("{$i} months ago"));
                $series[] = [
                    'label' => $month,
                    'income' => Money::toDecimalString($incomeByMonth[$month] ?? 0),
                    'expense' => Money::toDecimalString($expenseByMonth[$month] ?? 0),
                ];
            }

            return $series;
        }

        $incomeByMonth = $this->monthlyTotalsFiltered($pdo, 'income_entries', 'entry_date', 'amount', $from, $to);
        $expenseByMonth = $this->monthlyTotalsFiltered($pdo, 'expense_entries', 'entry_date', 'amount', $from, $to);
        $monthLabels = $this->monthLabels($from, $to, $months);

        return array_map(static fn (string $m) => [
            'label' => $m,
            'income' => Money::toDecimalString($incomeByMonth[$m] ?? 0),
            'expense' => Money::toDecimalString($expenseByMonth[$m] ?? 0),
        ], $monthLabels);
    }

    /** @return array<string,int> month (Y-m) => total minor units */
    private function monthlyTotals(PDO $pdo, string $table, string $dateColumn, string $amountColumn, string $from): array
    {
        $stmt = $pdo->prepare("SELECT {$dateColumn} AS d, {$amountColumn} AS a FROM {$table} WHERE deleted_at IS NULL AND {$dateColumn} >= :from");
        $stmt->execute(['from' => $from]);

        $byMonth = [];
        foreach ($stmt->fetchAll() as $row) {
            $month = substr((string) $row['d'], 0, 7);
            $byMonth[$month] = ($byMonth[$month] ?? 0) + (int) $row['a'];
        }

        return $byMonth;
    }

    /** @return array<string,int> */
    private function monthlyTotalsFiltered(PDO $pdo, string $table, string $dateColumn, string $amountColumn, ?string $from, ?string $to): array
    {
        [$where, $params] = $this->dateFilter($dateColumn, $from, $to, 'mt');
        $stmt = $pdo->prepare("SELECT {$dateColumn} AS d, {$amountColumn} AS a FROM {$table} WHERE deleted_at IS NULL{$where}");
        $stmt->execute($params);

        $byMonth = [];
        foreach ($stmt->fetchAll() as $row) {
            $month = substr((string) $row['d'], 0, 7);
            $byMonth[$month] = ($byMonth[$month] ?? 0) + (int) $row['a'];
        }

        return $byMonth;
    }

    /**
     * @param array<string,int> $byMonth
     * @return list<array{label:string,value:string}>
     */
    private function buildMonthSeries(array $byMonth, ?string $from, ?string $to, int $fallbackMonths): array
    {
        return array_map(
            static fn (string $m) => ['label' => $m, 'value' => Money::toDecimalString($byMonth[$m] ?? 0)],
            $this->monthLabels($from, $to, $fallbackMonths)
        );
    }

    /** @return list<string> */
    private function monthLabels(?string $from, ?string $to, int $fallbackMonths): array
    {
        $endMonth = substr($to ?? gmdate('Y-m-d'), 0, 7);
        $startMonth = $from !== null
            ? substr($from, 0, 7)
            : gmdate('Y-m', strtotime($endMonth . '-01 ' . ($fallbackMonths - 1) . ' months ago'));

        $startTs = strtotime($startMonth . '-01');
        $endTs = strtotime($endMonth . '-01');
        if ($startTs === false || $endTs === false || $startTs > $endTs) {
            return [];
        }

        $labels = [];
        for ($ts = $startTs; $ts <= $endTs && count($labels) < 24; $ts = strtotime('+1 month', $ts)) {
            $labels[] = gmdate('Y-m', $ts);
        }

        return $labels;
    }

    private function normalizeDate(?string $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1 ? $value : null;
    }

    /** @return array{0:string,1:array<string,string>} */
    private function dateFilter(string $column, ?string $from, ?string $to, string $prefix): array
    {
        $clauses = [];
        $params = [];
        if ($from !== null) {
            $clauses[] = " AND {$column} >= :{$prefix}_from";
            $params["{$prefix}_from"] = $from;
        }
        if ($to !== null) {
            $clauses[] = " AND {$column} <= :{$prefix}_to";
            $params["{$prefix}_to"] = $to;
        }

        return [implode('', $clauses), $params];
    }

    /** @param array<string,string> $params */
    private function sum(PDO $pdo, string $sql, array $params = []): int
    {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        return (int) $stmt->fetchColumn();
    }
}

<?php

declare(strict_types=1);

namespace App\Services;

use App\Database\DatabaseConnection;
use App\Repositories\BankAccountRepository;
use App\Repositories\LedgerRepository;
use App\Support\Money;
use App\Support\Uuid;
use Throwable;

final class BankAccountService
{
    private const MONEY_KEYS = ['opening_balance', 'current_balance'];

    public function __construct(
        private readonly DatabaseConnection $connection,
        private readonly BankAccountRepository $banks,
        private readonly LedgerRepository $ledger,
    ) {
    }

    public function create(string $accountName, ?string $bankName, ?string $accountNumber, ?string $ifscCode, string $openingBalance): array
    {
        if (trim($accountName) === '') {
            throw new BusinessException('Account name is required.', 422);
        }

        $opening = Money::toMinorUnits($openingBalance);
        $now = gmdate('Y-m-d\TH:i:s\Z');
        $id = Uuid::v4();

        $this->banks->insert([
            'id' => $id,
            'account_name' => $accountName,
            'bank_name' => $bankName,
            'account_number' => $accountNumber,
            'ifsc_code' => $ifscCode,
            'opening_balance' => $opening,
            'current_balance' => $opening,
            'status' => 'active',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        if ($opening !== 0) {
            $this->ledger->post([
                'ledger_type' => 'bank', 'reference_type' => 'bank_accounts', 'reference_id' => $id,
                'entry_date' => gmdate('Y-m-d'), 'description' => 'Opening balance',
                'debit_amount' => $opening, 'credit_amount' => 0, 'payment_method' => null, 'narration' => null,
            ]);
        }

        return Money::formatRow($this->banks->findById($id), self::MONEY_KEYS);
    }

    /** @return list<array<string,mixed>> */
    public function listAll(bool $activeOnly = false): array
    {
        return Money::formatRows($this->banks->listAll($activeOnly), self::MONEY_KEYS);
    }

    public function findByIdOrFail(string $id): array
    {
        $account = $this->banks->findById($id);
        if ($account === null) {
            throw new BusinessException('Bank account not found.', 404);
        }

        return $account;
    }

    public function deposit(string $id, string $amount, ?string $narration, string $performedBy): array
    {
        return $this->applyTransaction($id, 'deposit', Money::toMinorUnits($amount), $narration, $performedBy);
    }

    public function withdraw(string $id, string $amount, ?string $narration, string $performedBy): array
    {
        $account = $this->findByIdOrFail($id);
        $minorAmount = Money::toMinorUnits($amount);
        if ($minorAmount > (int) $account['current_balance']) {
            throw new BusinessException('Insufficient balance for this withdrawal.', 422);
        }

        return $this->applyTransaction($id, 'withdrawal', $minorAmount, $narration, $performedBy);
    }

    /** @return list<array<string,mixed>> */
    public function listTransactions(string $id): array
    {
        $this->findByIdOrFail($id);

        return Money::formatRows($this->banks->listTransactions($id), ['amount']);
    }

    public function setStatus(string $id, string $status): array
    {
        if (!in_array($status, ['active', 'inactive'], true)) {
            throw new BusinessException('Status must be active or inactive.', 422);
        }

        $this->findByIdOrFail($id);
        $this->banks->setStatus($id, $status, gmdate('Y-m-d\TH:i:s\Z'));

        return Money::formatRow($this->banks->findById($id), self::MONEY_KEYS);
    }

    public function updateTransaction(
        string $bankAccountId,
        string $txnId,
        string $type,
        string $amount,
        ?string $narration,
        string $transactionDate,
    ): array {
        if (!in_array($type, ['deposit', 'withdrawal'], true)) {
            throw new BusinessException('Transaction type must be deposit or withdrawal.', 422);
        }

        $newAmount = Money::toMinorUnits($amount);
        if ($newAmount <= 0) {
            throw new BusinessException('Amount must be greater than zero.', 422);
        }

        $date = trim($transactionDate);
        if ($date === '') {
            throw new BusinessException('Transaction date is required.', 422);
        }

        $account = $this->findByIdOrFail($bankAccountId);
        $txn = $this->banks->findTransactionById($txnId, $bankAccountId);
        if ($txn === null) {
            throw new BusinessException('Bank transaction not found.', 404);
        }

        if ($txn['reference_type'] !== null && $txn['reference_type'] !== 'manual') {
            throw new BusinessException("This transaction is linked to {$txn['reference_type']} and must be updated from that module.", 422);
        }

        $oldEffect = $txn['transaction_type'] === 'deposit' ? (int) $txn['amount'] : -(int) $txn['amount'];
        $newEffect = $type === 'deposit' ? $newAmount : -$newAmount;
        $newBalance = (int) $account['current_balance'] - $oldEffect + $newEffect;

        if ($newBalance < 0) {
            throw new BusinessException('Insufficient balance for this transaction update.', 422);
        }

        $pdo = $this->connection->pdo();
        $pdo->beginTransaction();

        try {
            $now = gmdate('Y-m-d\TH:i:s\Z');
            $this->banks->updateBalance($bankAccountId, $newBalance, $now);
            $this->banks->updateTransaction($txnId, $type, $newAmount, $narration, $date);

            $delta = $newEffect - $oldEffect;
            if ($delta !== 0) {
                $this->ledger->post([
                    'ledger_type' => 'bank',
                    'reference_type' => 'bank_accounts',
                    'reference_id' => $bankAccountId,
                    'entry_date' => $date,
                    'description' => 'Transaction adjustment',
                    'debit_amount' => $delta > 0 ? $delta : 0,
                    'credit_amount' => $delta < 0 ? -$delta : 0,
                    'payment_method' => null,
                    'narration' => $narration,
                ]);
            }

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'account' => Money::formatRow($this->banks->findById($bankAccountId), self::MONEY_KEYS),
            'transaction' => Money::formatRow($this->banks->findTransactionById($txnId, $bankAccountId), ['amount']),
        ];
    }

    public function deleteTransaction(string $bankAccountId, string $txnId): array
    {
        $account = $this->findByIdOrFail($bankAccountId);
        $txn = $this->banks->findTransactionById($txnId, $bankAccountId);
        if ($txn === null) {
            throw new BusinessException('Bank transaction not found.', 404);
        }

        if ($txn['reference_type'] !== null && $txn['reference_type'] !== 'manual') {
            throw new BusinessException("This transaction is linked to {$txn['reference_type']} and must be deleted from that module.", 422);
        }

        $oldEffect = $txn['transaction_type'] === 'deposit' ? (int) $txn['amount'] : -(int) $txn['amount'];
        $newBalance = (int) $account['current_balance'] - $oldEffect;

        if ($newBalance < 0) {
            throw new BusinessException('Cannot delete this deposit because the remaining bank balance would become negative.', 422);
        }

        $pdo = $this->connection->pdo();
        $pdo->beginTransaction();

        try {
            $now = gmdate('Y-m-d\TH:i:s\Z');
            $this->banks->updateBalance($bankAccountId, $newBalance, $now);
            $this->banks->deleteTransaction($txnId);

            if ($oldEffect !== 0) {
                $this->ledger->post([
                    'ledger_type' => 'bank',
                    'reference_type' => 'bank_accounts',
                    'reference_id' => $bankAccountId,
                    'entry_date' => $txn['transaction_date'] ?? gmdate('Y-m-d'),
                    'description' => 'Transaction reversal',
                    'debit_amount' => $oldEffect < 0 ? -$oldEffect : 0,
                    'credit_amount' => $oldEffect > 0 ? $oldEffect : 0,
                    'payment_method' => null,
                    'narration' => $txn['narration'] ?? null,
                ]);
            }

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return Money::formatRow($this->banks->findById($bankAccountId), self::MONEY_KEYS);
    }

    public function update(string $id, string $accountName, ?string $bankName, ?string $accountNumber, ?string $ifscCode): array
    {
        if (trim($accountName) === '') {
            throw new BusinessException('Account name is required.', 422);
        }
        $this->findByIdOrFail($id);
        $this->banks->update($id, [
            'account_name' => $accountName,
            'bank_name' => $bankName,
            'account_number' => $accountNumber,
            'ifsc_code' => $ifscCode,
        ], gmdate('Y-m-d\TH:i:s\Z'));

        return $this->findByIdOrFail($id);
    }

    public function delete(string $id): void
    {
        $this->findByIdOrFail($id);
        $this->banks->softDelete($id, gmdate('Y-m-d\TH:i:s\Z'));
    }

    private function applyTransaction(string $id, string $type, int $amount, ?string $narration, string $performedBy): array
    {
        if ($amount <= 0) {
            throw new BusinessException('Amount must be greater than zero.', 422);
        }

        $account = $this->findByIdOrFail($id);
        if (($account['status'] ?? 'active') !== 'active') {
            throw new BusinessException('Cannot record transaction on an inactive bank account.', 422);
        }
        $pdo = $this->connection->pdo();
        $pdo->beginTransaction();

        try {
            $now = gmdate('Y-m-d\TH:i:s\Z');
            $today = gmdate('Y-m-d');
            $newBalance = $type === 'deposit'
                ? (int) $account['current_balance'] + $amount
                : (int) $account['current_balance'] - $amount;

            $this->banks->updateBalance($id, $newBalance, $now);
            $this->banks->insertTransaction([
                'bank_account_id' => $id,
                'transaction_type' => $type,
                'amount' => $amount,
                'reference_type' => 'manual',
                'reference_id' => null,
                'narration' => $narration,
                'transaction_date' => $today,
                'created_by' => $performedBy,
            ]);

            $this->ledger->post([
                'ledger_type' => 'bank', 'reference_type' => 'bank_accounts', 'reference_id' => $id,
                'entry_date' => $today, 'description' => $type === 'deposit' ? 'Deposit' : 'Withdrawal',
                'debit_amount' => $type === 'deposit' ? $amount : 0,
                'credit_amount' => $type === 'withdrawal' ? $amount : 0,
                'payment_method' => null, 'narration' => $narration,
            ]);

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return Money::formatRow($this->banks->findById($id), self::MONEY_KEYS);
    }
}

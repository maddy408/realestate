<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Database\DatabaseConnection;
use App\Support\Uuid;
use PDO;

final class BankAccountRepository
{
    private PDO $pdo;

    public function __construct(DatabaseConnection $connection)
    {
        $this->pdo = $connection->pdo();
    }

    public function insert(array $account): void
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO bank_accounts (id, account_name, bank_name, account_number, ifsc_code, opening_balance, current_balance, status, created_at, updated_at)
             VALUES (:id, :account_name, :bank_name, :account_number, :ifsc_code, :opening_balance, :current_balance, :status, :created_at, :updated_at)'
        );
        $stmt->execute($account);
    }

    /** @return array<string,mixed>|null */
    public function findById(string $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM bank_accounts WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();

        return $row === false ? null : $row;
    }

    /** @return list<array<string,mixed>> */
    public function listAll(bool $activeOnly = false): array
    {
        $sql = $activeOnly
            ? "SELECT * FROM bank_accounts WHERE status = 'active' ORDER BY account_name ASC"
            : 'SELECT * FROM bank_accounts ORDER BY account_name ASC';

        return $this->pdo->query($sql)->fetchAll();
    }

    public function setStatus(string $id, string $status, string $updatedAt): void
    {
        $this->pdo->prepare('UPDATE bank_accounts SET status = :status, updated_at = :updated_at WHERE id = :id')
            ->execute(['status' => $status, 'updated_at' => $updatedAt, 'id' => $id]);
    }

    public function updateBalance(string $id, int $newBalance, string $updatedAt): void
    {
        $this->pdo->prepare('UPDATE bank_accounts SET current_balance = :balance, updated_at = :updated_at WHERE id = :id')
            ->execute(['balance' => $newBalance, 'updated_at' => $updatedAt, 'id' => $id]);
    }

    public function insertTransaction(array $transaction): void
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO account_transactions (id, bank_account_id, transaction_type, amount, reference_type, reference_id, narration, transaction_date, created_by, created_at)
             VALUES (:id, :bank_account_id, :transaction_type, :amount, :reference_type, :reference_id, :narration, :transaction_date, :created_by, :created_at)'
        );
        $stmt->execute($transaction + ['id' => Uuid::v4(), 'created_at' => gmdate('Y-m-d\TH:i:s\Z')]);
    }

    /** @return list<array<string,mixed>> */
    public function listTransactions(string $bankAccountId): array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM account_transactions WHERE bank_account_id = :id ORDER BY created_at DESC');
        $stmt->execute(['id' => $bankAccountId]);

        return $stmt->fetchAll();
    }

    public function update(string $id, array $fields, string $updatedAt): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE bank_accounts SET account_name = :account_name, bank_name = :bank_name, account_number = :account_number, ifsc_code = :ifsc_code, updated_at = :updated_at WHERE id = :id'
        );
        $stmt->execute($fields + ['id' => $id, 'updated_at' => $updatedAt]);
    }

    /** @return array<string,mixed>|null */
    public function findTransactionById(string $id, string $bankAccountId): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM account_transactions WHERE id = :id AND bank_account_id = :bank_account_id');
        $stmt->execute(['id' => $id, 'bank_account_id' => $bankAccountId]);
        $row = $stmt->fetch();

        return $row === false ? null : $row;
    }

    public function updateTransaction(string $id, string $transactionType, int $amount, ?string $narration, string $transactionDate): void
    {
        $this->pdo->prepare(
            'UPDATE account_transactions SET transaction_type = :transaction_type, amount = :amount, narration = :narration, transaction_date = :transaction_date WHERE id = :id'
        )->execute([
            'id' => $id,
            'transaction_type' => $transactionType,
            'amount' => $amount,
            'narration' => $narration,
            'transaction_date' => $transactionDate,
        ]);
    }

    public function deleteTransaction(string $id): void
    {
        $this->pdo->prepare('DELETE FROM account_transactions WHERE id = :id')
            ->execute(['id' => $id]);
    }

    public function softDelete(string $id, string $deletedAt): void
    {
        $this->pdo->prepare('UPDATE bank_accounts SET deleted_at = :deleted_at, updated_at = :deleted_at WHERE id = :id')
            ->execute(['deleted_at' => $deletedAt, 'id' => $id]);
    }
}

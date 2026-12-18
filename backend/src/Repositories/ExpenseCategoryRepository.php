<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Database\DatabaseConnection;
use PDO;

final class ExpenseCategoryRepository
{
    private PDO $pdo;

    public function __construct(DatabaseConnection $connection)
    {
        $this->pdo = $connection->pdo();
    }

    public function insert(array $category): void
    {
        $this->pdo->prepare('INSERT INTO expense_categories (id, name, status, created_at, updated_at) VALUES (:id, :name, :status, :created_at, :updated_at)')
            ->execute($category);
    }

    /** @return array<string,mixed>|null */
    public function findById(string $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM expense_categories WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();

        return $row === false ? null : $row;
    }

    /** @return list<array<string,mixed>> */
    public function listAll(bool $activeOnly = false): array
    {
        $sql = $activeOnly
            ? "SELECT * FROM expense_categories WHERE status = 'active' ORDER BY name ASC"
            : 'SELECT * FROM expense_categories ORDER BY name ASC';

        return $this->pdo->query($sql)->fetchAll();
    }

    public function update(string $id, string $name, string $status, string $updatedAt): void
    {
        $this->pdo->prepare('UPDATE expense_categories SET name = :name, status = :status, updated_at = :updated_at WHERE id = :id')
            ->execute(['id' => $id, 'name' => $name, 'status' => $status, 'updated_at' => $updatedAt]);
    }

    public function setStatus(string $id, string $status, string $updatedAt): void
    {
        $this->pdo->prepare('UPDATE expense_categories SET status = :status, updated_at = :updated_at WHERE id = :id')
            ->execute(['id' => $id, 'status' => $status, 'updated_at' => $updatedAt]);
    }

    public function hasEntries(string $id): bool
    {
        $stmt = $this->pdo->prepare('SELECT 1 FROM expense_entries WHERE category_id = :id LIMIT 1');
        $stmt->execute(['id' => $id]);

        return $stmt->fetchColumn() !== false;
    }

    public function delete(string $id): void
    {
        $this->pdo->prepare('DELETE FROM expense_categories WHERE id = :id')->execute(['id' => $id]);
    }
}

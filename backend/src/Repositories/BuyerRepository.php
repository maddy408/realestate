<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Database\DatabaseConnection;
use PDO;

final class BuyerRepository
{
    private PDO $pdo;

    public function __construct(DatabaseConnection $connection)
    {
        $this->pdo = $connection->pdo();
    }

    public function insert(array $buyer): void
    {
        $stmt = $this->pdo->prepare(
            'INSERT INTO buyers (id, land_id, buyer_name, contact, address, offer_amount, advance, balance, desired_cent_hundredths, desired_rate_per_cent, created_at, updated_at)
             VALUES (:id, :land_id, :buyer_name, :contact, :address, :offer_amount, :advance, :balance, :desired_cent_hundredths, :desired_rate_per_cent, :created_at, :updated_at)'
        );
        $stmt->execute([
            'desired_cent_hundredths' => null,
            'desired_rate_per_cent' => null,
        ] + $buyer);
    }

    public function assignToLand(string $id, string $landId, string $updatedAt): void
    {
        $this->pdo->prepare('UPDATE buyers SET land_id = :land_id, updated_at = :updated_at WHERE id = :id')
            ->execute(['land_id' => $landId, 'updated_at' => $updatedAt, 'id' => $id]);
    }

    public function update(string $id, array $fields, string $updatedAt): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE buyers SET buyer_name = :buyer_name, contact = :contact, address = :address,
                offer_amount = :offer_amount, advance = :advance, balance = :balance,
                desired_cent_hundredths = :desired_cent_hundredths, desired_rate_per_cent = :desired_rate_per_cent,
                updated_at = :updated_at
             WHERE id = :id'
        );
        $stmt->execute([
            'id' => $id,
            'buyer_name' => $fields['buyer_name'],
            'contact' => $fields['contact'],
            'address' => $fields['address'],
            'offer_amount' => $fields['offer_amount'],
            'advance' => $fields['advance'],
            'balance' => $fields['balance'],
            'desired_cent_hundredths' => $fields['desired_cent_hundredths'],
            'desired_rate_per_cent' => $fields['desired_rate_per_cent'],
            'updated_at' => $updatedAt,
        ]);
    }

    public function hasSales(string $buyerId): bool
    {
        $stmt = $this->pdo->prepare('SELECT COUNT(*) FROM land_sales WHERE buyer_id = :id');
        $stmt->execute(['id' => $buyerId]);

        return (int) $stmt->fetchColumn() > 0;
    }

    public function delete(string $id): void
    {
        $this->pdo->prepare('DELETE FROM buyers WHERE id = :id')->execute(['id' => $id]);
    }

    /** @return list<array<string,mixed>> */
    public function listAll(): array
    {
        return $this->pdo->query(
            "SELECT b.*,
                    CASE WHEN EXISTS (
                        SELECT 1 FROM land_sales ls
                        WHERE ls.buyer_id = b.id
                          AND (ls.status = 'completed'
                               OR COALESCE((SELECT SUM(p.amount) FROM land_sale_payments p WHERE p.land_sale_id = ls.id), 0) >= ls.sale_amount)
                    ) THEN 1 ELSE 0 END AS is_purchased
             FROM buyers b
             ORDER BY b.created_at DESC"
        )->fetchAll();
    }

    /** @return array<string,mixed>|null */
    public function findById(string $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM buyers WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();

        return $row === false ? null : $row;
    }

    /** @return list<array<string,mixed>> */
    public function listByLand(string $landId): array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM buyers WHERE land_id = :id ORDER BY offer_amount DESC');
        $stmt->execute(['id' => $landId]);

        return $stmt->fetchAll();
    }
}

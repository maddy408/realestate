<?php

declare(strict_types=1);

return [
    'description' => 'Add daily_interest_amount to finance_documents',
    'up' => function (PDO $pdo, string $driver): void {
        $pdo->exec('ALTER TABLE finance_documents ADD COLUMN daily_interest_amount BIGINT NULL');
    },
];

<?php

declare(strict_types=1);

return [
    'description' => 'Add status column to income_categories and expense_categories',
    'up' => function (PDO $pdo, string $driver): void {
        $pdo->exec("ALTER TABLE income_categories ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'active'");
        $pdo->exec("ALTER TABLE expense_categories ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'active'");
    },
];

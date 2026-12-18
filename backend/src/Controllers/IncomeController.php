<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Middleware\AuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Services\AuthService;
use App\Services\IncomeCategoryService;
use App\Services\IncomeService;

final class IncomeController
{
    public function __construct(
        private readonly IncomeService $income,
        private readonly IncomeCategoryService $categories,
        private readonly AuthService $auth,
    ) {
    }

    public function listCategories(array $query, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'income_expense.view');

        $activeOnly = ($query['active_only'] ?? '') === '1' || ($query['status'] ?? '') === 'active';

        return ['status' => 200, 'body' => ['categories' => $this->categories->listAll($activeOnly)]];
    }

    /** @param array<string,mixed> $input */
    public function createCategory(array $input, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'income_expense.manage');

        $category = $this->categories->create((string) ($input['name'] ?? ''), (string) ($input['status'] ?? 'active'));

        return ['status' => 201, 'body' => ['category' => $category]];
    }

    /** @param array<string,mixed> $input @param array<string,string> $params */
    public function updateCategory(array $input, array $params, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'income_expense.manage');

        $category = $this->categories->update(
            $params['id'],
            (string) ($input['name'] ?? ''),
            (string) ($input['status'] ?? 'active'),
        );

        return ['status' => 200, 'body' => ['category' => $category]];
    }

    /** @param array<string,mixed> $input @param array<string,string> $params */
    public function setCategoryStatus(array $input, array $params, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'income_expense.manage');

        $category = $this->categories->setStatus($params['id'], (string) ($input['status'] ?? ''));

        return ['status' => 200, 'body' => ['category' => $category]];
    }

    /** @param array<string,string> $params */
    public function deleteCategory(array $params, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'income_expense.manage');

        $this->categories->delete($params['id']);

        return ['status' => 200, 'body' => ['deleted' => true]];
    }

    public function search(array $query, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'income_expense.view');

        return ['status' => 200, 'body' => ['entries' => $this->income->search($query['from'] ?? null, $query['to'] ?? null, $query['category_id'] ?? null)]];
    }

    /** @param array<string,mixed> $input */
    public function create(array $input, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'income_expense.manage');

        $entry = $this->income->create(
            (string) ($input['category_id'] ?? ''),
            (string) ($input['entry_date'] ?? gmdate('Y-m-d')),
            (string) ($input['amount'] ?? '0'),
            (string) ($input['payment_method'] ?? 'cash'),
            $this->nullableString($input['bank_account_id'] ?? null),
            $this->nullableString($input['bill_number'] ?? null),
            $this->nullableString($input['receipt_number'] ?? null),
            $this->nullableString($input['narration'] ?? null),
            (string) $claims['sub'],
        );

        return ['status' => 201, 'body' => ['entry' => $entry]];
    }

    public function delete(array $params, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'income_expense.manage');

        $this->income->delete($params['id']);

        return ['status' => 200, 'body' => ['deleted' => true]];
    }

    private function nullableString(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }
        $value = trim((string) $value);

        return $value === '' ? null : $value;
    }
}

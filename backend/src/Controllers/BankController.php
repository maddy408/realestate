<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Middleware\AuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Services\AuthService;
use App\Services\BankAccountService;

final class BankController
{
    public function __construct(
        private readonly BankAccountService $banks,
        private readonly AuthService $auth,
    ) {
    }

    public function list(array $query, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'bank.view');

        $activeOnly = ($query['active_only'] ?? '') === '1' || ($query['status'] ?? '') === 'active';

        return ['status' => 200, 'body' => ['accounts' => $this->banks->listAll($activeOnly)]];
    }

    /** @param array<string,mixed> $input */
    public function create(array $input, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'bank.manage');

        $account = $this->banks->create(
            (string) ($input['account_name'] ?? ''),
            $this->nullableString($input['bank_name'] ?? null),
            $this->nullableString($input['account_number'] ?? null),
            $this->nullableString($input['ifsc_code'] ?? null),
            (string) ($input['opening_balance'] ?? '0'),
        );

        return ['status' => 201, 'body' => ['account' => $account]];
    }

    /** @param array<string,mixed> $input @param array<string,string> $params */
    public function deposit(array $input, array $params, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'bank.manage');

        $account = $this->banks->deposit($params['id'], (string) ($input['amount'] ?? '0'), $this->nullableString($input['narration'] ?? null), (string) $claims['sub']);

        return ['status' => 200, 'body' => ['account' => $account]];
    }

    /** @param array<string,mixed> $input @param array<string,string> $params */
    public function withdraw(array $input, array $params, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'bank.manage');

        $account = $this->banks->withdraw($params['id'], (string) ($input['amount'] ?? '0'), $this->nullableString($input['narration'] ?? null), (string) $claims['sub']);

        return ['status' => 200, 'body' => ['account' => $account]];
    }

    public function listTransactions(array $params, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'bank.view');

        return ['status' => 200, 'body' => ['transactions' => $this->banks->listTransactions($params['id'])]];
    }

    /** @param array<string,mixed> $input */
    public function update(array $input, array $params, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'bank.manage');

        $account = $this->banks->update(
            $params['id'],
            (string) ($input['account_name'] ?? ''),
            $this->nullableString($input['bank_name'] ?? null),
            $this->nullableString($input['account_number'] ?? null),
            $this->nullableString($input['ifsc_code'] ?? null),
        );

        return ['status' => 200, 'body' => ['account' => $account]];
    }

    /** @param array<string,mixed> $input @param array<string,string> $params */
    public function setStatus(array $input, array $params, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'bank.manage');

        $account = $this->banks->setStatus($params['id'], (string) ($input['status'] ?? ''));

        return ['status' => 200, 'body' => ['account' => $account]];
    }

    /** @param array<string,mixed> $input @param array<string,string> $params */
    public function updateTransaction(array $input, array $params, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'bank.manage');

        $result = $this->banks->updateTransaction(
            $params['id'],
            $params['txnId'],
            (string) ($input['transaction_type'] ?? 'deposit'),
            (string) ($input['amount'] ?? '0'),
            $this->nullableString($input['narration'] ?? null),
            (string) ($input['transaction_date'] ?? gmdate('Y-m-d')),
        );

        return ['status' => 200, 'body' => $result];
    }

    /** @param array<string,string> $params */
    public function deleteTransaction(array $params, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'bank.manage');

        $account = $this->banks->deleteTransaction($params['id'], $params['txnId']);

        return ['status' => 200, 'body' => ['account' => $account, 'deleted' => true]];
    }

    public function delete(array $params, ?string $authorizationHeader): array
    {
        $claims = AuthMiddleware::authenticate($this->auth, $authorizationHeader);
        PermissionMiddleware::require($this->auth, $claims, 'bank.manage');

        $this->banks->delete($params['id']);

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

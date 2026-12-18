<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Middleware\AuthMiddleware;
use App\Services\AuthService;
use App\Services\DashboardService;

final class DashboardController
{
    public function __construct(
        private readonly DashboardService $dashboard,
        private readonly AuthService $auth,
    ) {
    }

    /** @param array<string,mixed> $query */
    public function summary(?string $authorizationHeader, array $query = []): array
    {
        AuthMiddleware::authenticate($this->auth, $authorizationHeader);

        $from = isset($query['from']) && is_string($query['from']) && trim($query['from']) !== '' ? trim($query['from']) : null;
        $to = isset($query['to']) && is_string($query['to']) && trim($query['to']) !== '' ? trim($query['to']) : null;

        return ['status' => 200, 'body' => $this->dashboard->summary($from, $to)];
    }
}

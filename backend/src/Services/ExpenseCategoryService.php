<?php

declare(strict_types=1);

namespace App\Services;

use App\Repositories\ExpenseCategoryRepository;
use App\Support\Uuid;
use PDOException;

final class ExpenseCategoryService
{
    public function __construct(private readonly ExpenseCategoryRepository $categories)
    {
    }

    public function create(string $name, string $status = 'active'): array
    {
        $name = trim($name);
        if ($name === '') {
            throw new BusinessException('Category name is required.', 422);
        }
        if (!in_array($status, ['active', 'inactive'], true)) {
            throw new BusinessException('Status must be active or inactive.', 422);
        }

        $now = gmdate('Y-m-d\TH:i:s\Z');
        $id = Uuid::v4();

        try {
            $this->categories->insert(['id' => $id, 'name' => $name, 'status' => $status, 'created_at' => $now, 'updated_at' => $now]);
        } catch (PDOException $e) {
            throw new BusinessException("Category \"{$name}\" already exists.", 409, previous: $e);
        }

        return $this->categories->findById($id);
    }

    /** @return list<array<string,mixed>> */
    public function listAll(bool $activeOnly = false): array
    {
        return $this->categories->listAll($activeOnly);
    }

    public function update(string $id, string $name, string $status): array
    {
        $name = trim($name);
        if ($name === '') {
            throw new BusinessException('Category name is required.', 422);
        }
        if (!in_array($status, ['active', 'inactive'], true)) {
            throw new BusinessException('Status must be active or inactive.', 422);
        }
        $this->findByIdOrFail($id);

        try {
            $this->categories->update($id, $name, $status, gmdate('Y-m-d\TH:i:s\Z'));
        } catch (PDOException $e) {
            throw new BusinessException("Category \"{$name}\" already exists.", 409, previous: $e);
        }

        return $this->categories->findById($id);
    }

    public function setStatus(string $id, string $status): array
    {
        if (!in_array($status, ['active', 'inactive'], true)) {
            throw new BusinessException('Status must be active or inactive.', 422);
        }
        $this->findByIdOrFail($id);
        $this->categories->setStatus($id, $status, gmdate('Y-m-d\TH:i:s\Z'));

        return $this->categories->findById($id);
    }

    public function delete(string $id): void
    {
        $this->findByIdOrFail($id);
        if ($this->categories->hasEntries($id)) {
            throw new BusinessException('Cannot delete this category because expense entries are linked to it. Deactivate it instead.', 409);
        }
        $this->categories->delete($id);
    }

    public function findByIdOrFail(string $id): array
    {
        $category = $this->categories->findById($id);
        if ($category === null) {
            throw new BusinessException('Expense category not found.', 404);
        }

        return $category;
    }
}

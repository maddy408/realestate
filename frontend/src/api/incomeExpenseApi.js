import { apiClient } from './client';

export const incomeApi = {
  listCategories: () => apiClient.get('/income/categories').then((r) => r.data.categories),
  createCategory: (name, status = 'active') => apiClient.post('/income/categories', { name, status }).then((r) => r.data.category),
  updateCategory: (id, payload) => apiClient.post(`/income/categories/${id}`, payload).then((r) => r.data.category),
  setCategoryStatus: (id, status) => apiClient.post(`/income/categories/${id}/status`, { status }).then((r) => r.data.category),
  deleteCategory: (id) => apiClient.post(`/income/categories/${id}/delete`).then((r) => r.data),
  search: (from, to, categoryId) => apiClient.get('/income', { params: { from, to, category_id: categoryId } }).then((r) => r.data.entries),
  create: (payload) => apiClient.post('/income', payload).then((r) => r.data.entry),
  delete: (id) => apiClient.post(`/income/${id}/delete`).then((r) => r.data),
};

export const expenseApi = {
  listCategories: () => apiClient.get('/expense/categories').then((r) => r.data.categories),
  createCategory: (name, status = 'active') => apiClient.post('/expense/categories', { name, status }).then((r) => r.data.category),
  updateCategory: (id, payload) => apiClient.post(`/expense/categories/${id}`, payload).then((r) => r.data.category),
  setCategoryStatus: (id, status) => apiClient.post(`/expense/categories/${id}/status`, { status }).then((r) => r.data.category),
  deleteCategory: (id) => apiClient.post(`/expense/categories/${id}/delete`).then((r) => r.data),
  search: (from, to, categoryId) => apiClient.get('/expense', { params: { from, to, category_id: categoryId } }).then((r) => r.data.entries),
  create: (payload) => apiClient.post('/expense', payload).then((r) => r.data.entry),
  delete: (id) => apiClient.post(`/expense/${id}/delete`).then((r) => r.data),
};

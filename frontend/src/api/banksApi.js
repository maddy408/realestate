import { apiClient } from './client';

export const banksApi = {
  list: () => apiClient.get('/banks').then((r) => r.data.accounts),
  listActive: () => apiClient.get('/banks', { params: { active_only: 1 } }).then((r) => r.data.accounts),
  create: (payload) => apiClient.post('/banks', payload).then((r) => r.data.account),
  update: (id, payload) => apiClient.post(`/banks/${id}`, payload).then((r) => r.data.account),
  setStatus: (id, status) => apiClient.post(`/banks/${id}/status`, { status }).then((r) => r.data.account),
  delete: (id) => apiClient.post(`/banks/${id}/delete`).then((r) => r.data),
  deposit: (id, amount, narration) => apiClient.post(`/banks/${id}/deposit`, { amount, narration }).then((r) => r.data.account),
  withdraw: (id, amount, narration) => apiClient.post(`/banks/${id}/withdraw`, { amount, narration }).then((r) => r.data.account),
  listTransactions: (id) => apiClient.get(`/banks/${id}/transactions`).then((r) => r.data.transactions),
  updateTransaction: (bankId, txnId, payload) => apiClient.post(`/banks/${bankId}/transactions/${txnId}`, payload).then((r) => r.data),
  deleteTransaction: (bankId, txnId) => apiClient.post(`/banks/${bankId}/transactions/${txnId}/delete`).then((r) => r.data),
};

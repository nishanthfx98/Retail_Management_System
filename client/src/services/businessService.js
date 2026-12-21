import api from './api';

export const dashboardService = {
  async getStats() {
    const { data } = await api.get('/dashboard/stats');
    return data.data;
  },
  async getRecent(limit = 6) {
    const { data } = await api.get('/dashboard/recent-transactions', { params: { limit } });
    return data.data;
  },
};

export const shopkeeperService = {
  async list(params = {}) {
    const { data } = await api.get('/shopkeepers', { params });
    return data;
  },
  async getById(id) {
    const { data } = await api.get(`/shopkeepers/${id}`);
    return data.data;
  },
  async create(payload) {
    const { data } = await api.post('/shopkeepers', payload);
    return data.data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/shopkeepers/${id}`, payload);
    return data.data;
  },
  async remove(id, { force = false } = {}) {
    const { data } = await api.delete(`/shopkeepers/${id}`, {
      params: force ? { force: 'true' } : {},
    });
    return data;
  },
};

export const purchaseService = {
  async list(params = {}) {
    const { data } = await api.get('/purchases', { params });
    return data;
  },
  async getById(id) {
    const { data } = await api.get(`/purchases/${id}`);
    return data.data;
  },
  async create(payload) {
    const { data } = await api.post('/purchases', payload);
    return data.data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/purchases/${id}`, payload);
    return data.data;
  },
  async remove(id) {
    const { data } = await api.delete(`/purchases/${id}`);
    return data;
  },
};

export const transactionService = {
  async list(params = {}) {
    const { data } = await api.get('/transactions', { params });
    return data;
  },
  async getById(id) {
    const { data } = await api.get(`/transactions/${id}`);
    return data.data;
  },
  async create(payload) {
    const { data } = await api.post('/transactions', payload);
    return data.data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/transactions/${id}`, payload);
    return data.data;
  },
  async remove(id) {
    const { data } = await api.delete(`/transactions/${id}`);
    return data;
  },
};

export const paymentService = {
  async list(params = {}) {
    const { data } = await api.get('/payments', { params });
    return data;
  },
  async create(payload) {
    const { data } = await api.post('/payments', payload);
    return data.data;
  },
  async remove(id) {
    const { data } = await api.delete(`/payments/${id}`);
    return data;
  },
};

export const ledgerService = {
  async getByShopkeeper(shopkeeperId, params = {}) {
    const { data } = await api.get(`/ledger/${shopkeeperId}`, { params });
    return data.data;
  },
};

export const reportService = {
  async getSales(params = {}) {
    const { data } = await api.get('/reports/sales', { params });
    return data.data;
  },
  async getOutstanding(params = {}) {
    const { data } = await api.get('/reports/outstanding', { params });
    return data.data;
  },
};

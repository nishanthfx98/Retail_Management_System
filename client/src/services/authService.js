import api from './api';

export const authService = {
  async login(payload) {
    const { data } = await api.post('/auth/login', payload);
    return data;
  },
  async register(payload) {
    const { data } = await api.post('/auth/register', payload);
    return data;
  },
  async getMe() {
    const { data } = await api.get('/auth/me');
    return data;
  },
  async updateSettings(payload) {
    const { data } = await api.put('/auth/settings', payload);
    return data;
  },
};

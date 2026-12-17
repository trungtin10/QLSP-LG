import api from "./api";

const toolAccountService = {
  getUsers: async (params = {}) => {
    const response = await api.get("/tool/admin/users", { params });
    return response.data;
  },

  createUser: async (data) => {
    const response = await api.post("/tool/admin/users", data);
    return response.data;
  },

  updateUser: async (id, tool) => {
    const response = await api.put(`/tool/admin/users/${id}`, { tool });
    return response.data;
  },

  resetDevices: async (id) => {
    const response = await api.post(`/tool/admin/users/${id}/reset-devices`);
    return response.data;
  },
};

export default toolAccountService;

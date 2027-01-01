import axios from 'axios';
import type { Category } from '../types';
import { apiClient } from './apiClient';

interface ApiResponse<T> { success: boolean; message: string; data: T }
const publicPath = '/categories';
const adminPath = '/admin/categories';
async function request<T>(call: () => Promise<{ data: ApiResponse<T> }>): Promise<T> {
  try { return (await call()).data.data; }
  catch (error) {
    if (axios.isAxiosError<{ message?: string; fieldErrors?: Record<string, string> }>(error)) {
      const body = error.response?.data;
      throw new Error((body?.fieldErrors && Object.values(body.fieldErrors)[0]) ||
        body?.message || error.message || 'Category API request failed', { cause: error });
    }
    throw error;
  }
}
export const categoryService = {
  async getCategories(): Promise<Category[]> {
    return request(() => apiClient.get<ApiResponse<Category[]>>(publicPath));
  },
  async getAdminCategories(): Promise<Category[]> {
    return request(() => apiClient.get<ApiResponse<Category[]>>(adminPath));
  },
  async createCategory(name: string, description: string, iconName?: string): Promise<Category> {
    return request(() => apiClient.post<ApiResponse<Category>>(adminPath, { name, description, iconName }));
  },
  async updateCategory(id: string, name: string, description: string): Promise<Category> {
    return request(() => apiClient.patch<ApiResponse<Category>>(`${adminPath}/${encodeURIComponent(id)}`, { name, description }));
  },
  async deleteCategory(id: string): Promise<void> {
    await request(() => apiClient.delete<ApiResponse<null>>(`${adminPath}/${encodeURIComponent(id)}`));
  }
};

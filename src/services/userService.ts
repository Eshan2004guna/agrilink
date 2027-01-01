import axios from 'axios';
import type { User, UserStatus } from '../types';
import { apiClient } from './apiClient';

interface ApiResponse<T> { success: boolean; data: T }
async function request<T>(call: () => Promise<{ data: ApiResponse<T> }>): Promise<T> {
  try { return (await call()).data.data; }
  catch (error) {
    if (axios.isAxiosError(error)) throw new Error(error.response?.data?.message || error.message || 'User API request failed', { cause: error });
    throw error;
  }
}
export const userService = {
  getAllUsers(): Promise<User[]> {
    return request(() => apiClient.get<ApiResponse<User[]>>('/admin/users'));
  },
  updateUserStatus(userId: string, status: UserStatus): Promise<User> {
    return request(() => apiClient.patch<ApiResponse<User>>(`/admin/users/${encodeURIComponent(userId)}/status`, { status }));
  },
};

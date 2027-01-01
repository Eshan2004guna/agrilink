import axios from 'axios';
import { User, UserRole } from '../types';
import { apiClient, markSessionChanged } from './apiClient';

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
}

interface ApiErrorResponse {
  message?: string;
  fieldErrors?: Record<string, string>;
}

const getErrorMessage = (error: unknown): Error => {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const response = error.response;
    const fieldMessage = response?.data?.fieldErrors
      ? Object.values(response.data.fieldErrors)[0]
      : undefined;
    return new Error(
      fieldMessage || response?.data?.message || error.message || 'API request failed'
    );
  }
  return error instanceof Error ? error : new Error('API request failed');
};

export const authService = {
  async checkEmailExists(_email: string): Promise<boolean> {
    throw new Error(
      'Password reset email lookup is unavailable until backend email infrastructure is configured.'
    );
  },

  async login(email: string, password?: string): Promise<User> {
    if (!password) {
      throw new Error('Password is required');
    }
    try {
      const response = await apiClient.post<ApiResponse<User>>('/auth/login', {
        email: email.trim(),
        password,
      });
      markSessionChanged();
      return response.data.data;
    } catch (error) {
      throw getErrorMessage(error);
    }
  },

  async register(data: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    role: UserRole;
    password?: string;
  }): Promise<User> {
    if (!data.password) {
      throw new Error('Password is required');
    }
    try {
      const response = await apiClient.post<ApiResponse<User>>('/auth/register', {
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        email: data.email.trim(),
        phone: data.phone.trim(),
        role: data.role,
        password: data.password,
      });
      return response.data.data;
    } catch (error) {
      throw getErrorMessage(error);
    }
  },

  async getCurrentUser(): Promise<User | null> {
    try {
      const response = await apiClient.get<ApiResponse<User>>('/auth/me');
      return response.data.data;
    } catch (error) {
      if (axios.isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) {
        return null;
      }
      throw getErrorMessage(error);
    }
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post<ApiResponse<void>>('/auth/logout');
      markSessionChanged();
    } catch (error) {
      throw getErrorMessage(error);
    }
  },

  async updateProfile(userId: string, updates: Partial<User>): Promise<User> {
    void userId;
    try {
      const response = await apiClient.patch<ApiResponse<User>>('/users/me', {
        firstName: updates.firstName,
        lastName: updates.lastName,
        email: updates.email,
        phone: updates.phone,
        district: updates.district,
        address: updates.address,
        avatarUrl: updates.avatarUrl,
      });
      return response.data.data;
    } catch (error) {
      throw getErrorMessage(error);
    }
  },

  async changePassword(userId: string, currentPass: string, newPass: string): Promise<void> {
    void userId;
    try {
      await apiClient.post<ApiResponse<void>>('/auth/change-password', {
        currentPassword: currentPass,
        newPassword: newPass,
      });
      markSessionChanged();
    } catch (error) {
      throw getErrorMessage(error);
    }
  },

  async resetPassword(_email: string, _newPass: string): Promise<User> {
    throw new Error(
      'Password reset is unavailable until backend email infrastructure is configured.'
    );
  },
};

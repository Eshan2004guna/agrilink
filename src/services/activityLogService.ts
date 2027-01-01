import axios from 'axios';
import type { ActivityLogItem } from '../types';
import { apiClient } from './apiClient';

export const activityLogService = {
  async getLogs(): Promise<ActivityLogItem[]> {
    try {
      return (await apiClient.get<{success: boolean; data: ActivityLogItem[]}>('/admin/activity-logs')).data.data;
    } catch (error) {
      if (axios.isAxiosError(error)) throw new Error(error.response?.data?.message || error.message || 'Audit API request failed', { cause: error });
      throw error;
    }
  },
};

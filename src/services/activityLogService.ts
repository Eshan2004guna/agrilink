import { ActivityCategory, ActivityLogItem, UserRole } from '../types';
import { getStoredData, setStoredData, STORAGE_KEYS } from '../utils/storage';

const INITIAL_LOGS: ActivityLogItem[] = [
  {
    id: 'log-1',
    actorName: 'System',
    actorRole: 'SYSTEM',
    action: 'Demo workspace initialized',
    details: 'Seeded initial Sri Lankan farms, crops, products, orders, and reference market rates.',
    category: 'SYSTEM',
    createdAt: new Date().toISOString(),
  },
];

const loadLogs = (): ActivityLogItem[] => {
  const stored = getStoredData<ActivityLogItem[] | null>(STORAGE_KEYS.ACTIVITY_LOGS, null);
  if (stored) return stored;
  setStoredData(STORAGE_KEYS.ACTIVITY_LOGS, INITIAL_LOGS);
  return [...INITIAL_LOGS];
};

export const activityLogService = {
  async getLogs(): Promise<ActivityLogItem[]> {
    await new Promise((resolve) => setTimeout(resolve, 100));
    return loadLogs();
  },

  log(entry: {
    actorName: string;
    actorRole: UserRole | 'SYSTEM';
    action: string;
    details: string;
    category: ActivityCategory;
  }): void {
    const logs = loadLogs();
    logs.unshift({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...entry,
      createdAt: new Date().toISOString(),
    });
    // Keep latest 100 entries
    setStoredData(STORAGE_KEYS.ACTIVITY_LOGS, logs.slice(0, 100));
  },
};

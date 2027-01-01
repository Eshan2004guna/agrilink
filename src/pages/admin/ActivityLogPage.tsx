import React, { useEffect, useState } from 'react';
import { activityLogService } from '../../services/activityLogService';
import { ActivityLogItem } from '../../types';
import { SearchBar } from '../../components/marketplace/SearchBar';
import { Select } from '../../components/common/Select';
import { ErrorMessage } from '../../components/feedback/ErrorMessage';
import { LoadingSpinner } from '../../components/feedback/LoadingSpinner';
import { EmptyState } from '../../components/feedback/EmptyState';
import { Activity } from 'lucide-react';

export const ActivityLogPage: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        setLogs(await activityLogService.getLogs());
      } catch (err) {
        setLogs([]);
        setError(err instanceof Error ? err.message : "Unable to load audit history");
      } finally {
        setIsLoading(false);
      }
    };
  useEffect(() => { void load(); }, []);

  const filtered = logs.filter((log) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      log.action.toLowerCase().includes(q) ||
      log.details.toLowerCase().includes(q) ||
      log.actorName.toLowerCase().includes(q) || log.targetId.toLowerCase().includes(q);
    const matchesCat = category === 'ALL' || log.category === category;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs">
        <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
          <Activity className="w-6 h-6 text-purple-700" />
          <span>Platform Activity Log</span>
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Latest 500 server-recorded administrative events. Older events remain in the database.
        </p>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs grid grid-cols-1 sm:grid-cols-12 gap-4">
        <div className="sm:col-span-8">
          <SearchBar value={search} onChange={setSearch} placeholder="Search actions, details, or actor..." />
        </div>
        <div className="sm:col-span-4">
          <Select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={['ALL', 'USER', 'PRODUCT', 'CATEGORY', 'MARKET_PRICE', 'ORDER', 'SYSTEM']}
          />
        </div>
      </div>

      {isLoading ? (
        <LoadingSpinner fullPage={false} message="Loading activity log..." />
      ) : error ? (
        <ErrorMessage message={error} onRetry={load} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Activity className="w-10 h-10" />}
          title="No Matching Logs"
          description="No activity entries match your filter."
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase">
                <th className="pb-3 pr-4">Timestamp</th>
                <th className="pb-3 pr-4">Actor</th>
                <th className="pb-3 pr-4">Category</th>
                <th className="pb-3 pr-4">Action</th>
                <th className="pb-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-4 text-slate-500 whitespace-nowrap">{new Date(log.createdAt).toLocaleString()}</td>
                  <td className="py-3 pr-4 font-bold text-slate-800 whitespace-nowrap">
                    {log.actorName} <span className="text-[10px] font-semibold text-slate-400">({log.actorRole})</span>
                  </td>
                  <td className="py-3 pr-4">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">{log.category}</span>
                  </td>
                  <td className="py-3 pr-4 font-semibold text-slate-900">{log.action}</td>
                  <td className="py-3 text-slate-600">{log.details}<div className="text-[10px] text-slate-400 break-all">Target: {log.targetId}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

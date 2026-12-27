import React, { useEffect, useState } from 'react';
import {
  farmerAnalyticsService,
  FinancialOverview,
  CropFinancialSummary,
  ExpenseItem,
} from '../../services/farmerAnalyticsService';
import { orderService } from '../../services/orderService';
import { useAuth } from '../../context/AuthContext';
import { Order } from '../../types';
import { LogExpenseModal } from '../../components/farmer/LogExpenseModal';
import { LoadingSpinner } from '../../components/feedback/LoadingSpinner';
import { Button } from '../../components/common/Button';
import {
  TrendingUp,
  DollarSign,
  PieChart,
  Sprout,
  BarChart3,
  PlusCircle,
  Award,
  ArrowUpRight,
  ShieldCheck,
  Receipt,
  Sparkles
} from 'lucide-react';

export const FarmerAnalyticsPage: React.FC = () => {
  const { user } = useAuth();
  const [overview, setOverview] = useState<FinancialOverview | null>(null);
  const [crops, setCrops] = useState<CropFinancialSummary[]>([]);
  const [expenseLogs, setExpenseLogs] = useState<ExpenseItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);

  const loadAnalyticsData = async () => {
    setIsLoading(true);
    try {
      const [ovData, cropData, expData, orderData] = await Promise.all([
        farmerAnalyticsService.getFinancialOverview(user?.id),
        farmerAnalyticsService.getCropSummaries(user?.id),
        farmerAnalyticsService.getExpenseLogs(user?.id),
        user ? orderService.getOrders('FARMER', user.id) : Promise.resolve([]),
      ]);
      setOverview(ovData);
      setCrops(cropData);
      setExpenseLogs(expData);
      setOrders(orderData);
    } catch (err) {
      console.error('Failed to load farmer analytics:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAnalyticsData();
  }, [user]);

  const activeOrders = orders.filter((o) => o.status !== 'CANCELLED');
  const orderRevenue = activeOrders.reduce((sum, o) => {
    const farmerItems = user ? o.items.filter((i) => i.farmerId === user.id) : o.items;
    return sum + farmerItems.reduce((s, item) => s + item.price * item.quantity, 0);
  }, 0);
  const deliveredOrdersCount = orders.filter((o) => o.status === 'DELIVERED').length;

  if (isLoading) {
    return <LoadingSpinner fullPage message="Loading yield & financial analytics..." />;
  }

  return (
    <div className="space-y-8 pb-12">
      {/* Header & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200 mb-1">
            <BarChart3 className="w-3.5 h-3.5" />
            Financial Intelligence
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Crop Yield & Financial Analytics
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Track cultivation costs, net profit margins, and harvest efficiency per acre.
          </p>
        </div>

        <Button
          variant="primary"
          onClick={() => setIsLogModalOpen(true)}
          leftIcon={<PlusCircle className="w-4 h-4" />}
          className="bg-emerald-700 hover:bg-emerald-800 shadow-md shrink-0"
        >
          Log Cultivation Expense
        </Button>
      </div>

      {/* Actual Marketplace Sales Summary (from local orders) */}
      <div className="bg-white rounded-2xl border border-emerald-200 p-5 shadow-2xs grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block">Marketplace Order Sales</span>
          <div className="text-2xl font-black text-slate-900 mt-0.5">Rs. {orderRevenue.toLocaleString()}</div>
          <span className="text-xs text-slate-500">From your {activeOrders.length} non-cancelled order(s)</span>
        </div>
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Delivered Orders</span>
          <div className="text-xl font-extrabold text-emerald-700 mt-0.5">{deliveredOrdersCount}</div>
          <span className="text-xs text-slate-500">Out of {orders.length} total order(s)</span>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
          <strong>Note:</strong> Crop revenue/yield cards below use <strong>sample demo baselines</strong> combined with your saved expense logs.
        </div>
      </div>

      {/* Top 4 Financial Metric Cards */}
      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Card 1: Total Revenue */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Harvest Revenue</span>
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl font-black text-slate-900">
              Rs. {overview.totalRevenue.toLocaleString()}
            </div>
            <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5" /> Across {overview.activeCropsCount} active crop fields
            </p>
          </div>

          {/* Card 2: Cultivation Costs */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Cultivation Costs</span>
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
                <Receipt className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl font-black text-slate-900">
              Rs. {overview.totalExpenses.toLocaleString()}
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              Seeds, labor, irrigation & transport
            </p>
          </div>

          {/* Card 3: Net Profit Margin */}
          <div className="bg-gradient-to-br from-emerald-900 to-emerald-950 p-5 rounded-2xl text-white shadow-md space-y-2 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">Net Profit Margin</span>
              <div className="w-9 h-9 rounded-xl bg-emerald-800 text-emerald-300 flex items-center justify-center font-bold border border-emerald-700">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl font-black text-white">
              Rs. {overview.netProfit.toLocaleString()}
            </div>
            <p className="text-[11px] text-emerald-300 font-bold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" /> {overview.overallProfitMarginPercent}% Profit Margin
            </p>
          </div>

          {/* Card 4: Total Harvest Yield */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Harvest Yield</span>
              <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                <Sprout className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl font-black text-slate-900">
              {overview.totalYieldKg.toLocaleString()} <span className="text-sm font-bold text-slate-500">kg</span>
            </div>
            <p className="text-[11px] text-blue-700 font-medium flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> High-yield district rating
            </p>
          </div>
        </div>
      )}

      {/* Main Section: Crop Breakdown Cards */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <PieChart className="w-5 h-5 text-emerald-700" />
          <span>Profitability & Yield Efficiency per Crop</span>
        </h2>

        {crops.length === 0 ? (
          <div className="bg-white p-8 rounded-2xl border border-dashed border-slate-200 text-center text-sm text-slate-500">
            No crop financial records found for your account yet. Start logging cultivation expenses or adding crops to track profitability.
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {crops.map((crop) => {
            const yieldDiff = crop.yieldPerAcreKg - crop.districtAverageYieldKg;
            const yieldDiffPercent = Math.round((yieldDiff / crop.districtAverageYieldKg) * 100);

            return (
              <div key={crop.cropId} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-5 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="font-extrabold text-slate-900 text-base">{crop.cropName}</h3>
                      <span className="text-xs text-slate-500 font-medium">{crop.landAreaAcres} Acres Cultivated</span>
                    </div>
                    <span className="font-extrabold text-xs text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-300">
                      {crop.profitMarginPercent}% Margin
                    </span>
                  </div>

                  {/* Financial Metrics */}
                  <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-100 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Revenue</span>
                      <span className="font-extrabold text-slate-900 text-sm">Rs. {crop.totalRevenue.toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Expenses</span>
                      <span className="font-bold text-amber-700 text-sm">Rs. {crop.totalExpenses.toLocaleString()}</span>
                    </div>
                  </div>

                  {/* Profit Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-500 font-medium">Net Profit:</span>
                      <span className="font-black text-emerald-700">Rs. {crop.netProfit.toLocaleString()}</span>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden flex">
                      <div
                        className="bg-emerald-700 h-full rounded-full transition-all duration-500"
                        style={{ width: `${crop.profitMarginPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Yield Benchmark Rating */}
                <div className="pt-3 border-t border-slate-100 space-y-1">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-500 font-medium">Harvest Yield / Acre:</span>
                    <span className="font-bold text-slate-900">{crop.yieldPerAcreKg.toLocaleString()} kg</span>
                  </div>
                  <div className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-amber-500" />
                    <span>+{yieldDiffPercent}% above district benchmark ({crop.districtAverageYieldKg} kg/acre)</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>

      {/* Expense Logs Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <Receipt className="w-4.5 h-4.5 text-emerald-700" />
            <span>Recent Cultivation Expenses Log ({expenseLogs.length})</span>
          </h3>
          <Button variant="outline" size="sm" onClick={() => setIsLogModalOpen(true)} className="text-xs">
            + Record Expense
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4">Crop Field</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Details / Notes</th>
                <th className="py-3.5 px-4 text-right">Amount (LKR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenseLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-4 font-semibold text-slate-700">{log.date}</td>
                  <td className="py-3.5 px-4 font-bold text-slate-900">{log.cropName}</td>
                  <td className="py-3.5 px-4">
                    <span className="font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                      {log.category}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-500">{log.notes || '—'}</td>
                  <td className="py-3.5 px-4 text-right font-extrabold text-slate-900 text-sm">
                    Rs. {log.amount.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Expense Modal */}
      <LogExpenseModal
        isOpen={isLogModalOpen}
        onClose={() => setIsLogModalOpen(false)}
        farmerId={user?.id || ''}
        crops={crops.map((c) => ({ id: c.cropId, name: c.cropName }))}
        onExpenseAdded={loadAnalyticsData}
      />
    </div>
  );
};

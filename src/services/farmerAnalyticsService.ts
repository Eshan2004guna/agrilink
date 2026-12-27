export type ExpenseCategory =
  | 'Seeds & Fertilizer'
  | 'Labor & Irrigation'
  | 'Land Preparation & Machinery'
  | 'Transport & Packaging';

export interface ExpenseItem {
  id: string;
  farmerId: string;
  cropId: string;
  cropName: string;
  category: ExpenseCategory;
  amount: number; // LKR
  date: string;
  notes?: string;
}

export interface CropFinancialSummary {
  cropId: string;
  farmerId: string;
  cropName: string;
  landAreaAcres: number;
  totalYieldKg: number;
  yieldPerAcreKg: number;
  districtAverageYieldKg: number;
  totalRevenue: number; // LKR
  totalExpenses: number; // LKR
  netProfit: number; // LKR
  profitMarginPercent: number; // %
  expensesByCategory: Record<ExpenseCategory, number>;
}

export interface FinancialOverview {
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  overallProfitMarginPercent: number;
  totalYieldKg: number;
  activeCropsCount: number;
}

const INITIAL_EXPENSES: ExpenseItem[] = [
  {
    id: 'exp-1',
    farmerId: 'user-farmer-1',
    cropId: 'crop-1',
    cropName: 'Nuwara Eliya Carrots',
    category: 'Seeds & Fertilizer',
    amount: 650000,
    date: '2026-08-10',
    notes: 'Highland organic compost and imported seeds',
  },
  {
    id: 'exp-2',
    farmerId: 'user-farmer-1',
    cropId: 'crop-1',
    cropName: 'Nuwara Eliya Carrots',
    category: 'Labor & Irrigation',
    amount: 520000,
    date: '2026-08-25',
    notes: 'Field weeding and sprinkler irrigation labor',
  },
  {
    id: 'exp-3',
    farmerId: 'user-farmer-1',
    cropId: 'crop-1',
    cropName: 'Nuwara Eliya Carrots',
    category: 'Land Preparation & Machinery',
    amount: 280000,
    date: '2026-08-05',
    notes: 'Terrace soil prep and rotary tiller rental',
  },
  {
    id: 'exp-4',
    farmerId: 'user-farmer-1',
    cropId: 'crop-1',
    cropName: 'Nuwara Eliya Carrots',
    category: 'Transport & Packaging',
    amount: 200000,
    date: '2026-09-02',
    notes: 'Transport to Colombo wholesale marketplace',
  },
  {
    id: 'exp-5',
    farmerId: 'user-farmer-2',
    cropId: 'crop-3',
    cropName: 'Jaffna Red Shallots',
    category: 'Seeds & Fertilizer',
    amount: 480000,
    date: '2026-07-15',
    notes: 'Premium Jaffna seed bulbs',
  },
  {
    id: 'exp-6',
    farmerId: 'user-farmer-2',
    cropId: 'crop-3',
    cropName: 'Jaffna Red Shallots',
    category: 'Labor & Irrigation',
    amount: 410000,
    date: '2026-08-12',
    notes: 'Harvesting and bulb drying labor',
  },
  {
    id: 'exp-7',
    farmerId: 'user-farmer-2',
    cropId: 'crop-3',
    cropName: 'Jaffna Red Shallots',
    category: 'Land Preparation & Machinery',
    amount: 210000,
    date: '2026-07-02',
    notes: 'Red soil bed preparation and irrigation pumps',
  },
  {
    id: 'exp-8',
    farmerId: 'user-farmer-2',
    cropId: 'crop-3',
    cropName: 'Jaffna Red Shallots',
    category: 'Transport & Packaging',
    amount: 140000,
    date: '2026-08-29',
    notes: 'Mesh sacks and northern freight transport',
  },
  {
    id: 'exp-9',
    farmerId: 'user-farmer-1',
    cropId: 'crop-4',
    cropName: 'Ceylon Cinnamon Bark',
    category: 'Seeds & Fertilizer',
    amount: 340000,
    date: '2026-08-01',
    notes: 'Organic soil enrichment and plant care',
  },
  {
    id: 'exp-10',
    farmerId: 'user-farmer-1',
    cropId: 'crop-4',
    cropName: 'Ceylon Cinnamon Bark',
    category: 'Labor & Irrigation',
    amount: 310000,
    date: '2026-08-18',
    notes: 'Skilled cinnamon peeling and curing labor',
  },
  {
    id: 'exp-11',
    farmerId: 'user-farmer-1',
    cropId: 'crop-4',
    cropName: 'Ceylon Cinnamon Bark',
    category: 'Land Preparation & Machinery',
    amount: 150000,
    date: '2026-07-22',
    notes: 'Estate maintenance and drying racks',
  },
  {
    id: 'exp-12',
    farmerId: 'user-farmer-1',
    cropId: 'crop-4',
    cropName: 'Ceylon Cinnamon Bark',
    category: 'Transport & Packaging',
    amount: 120000,
    date: '2026-09-01',
    notes: 'Export-grade bundling and delivery',
  },
];

const INITIAL_CROP_SUMMARIES: CropFinancialSummary[] = [
  {
    cropId: 'crop-1',
    farmerId: 'user-farmer-1',
    cropName: 'Nuwara Eliya Carrots',
    landAreaAcres: 2.5,
    totalYieldKg: 18500,
    yieldPerAcreKg: 7400,
    districtAverageYieldKg: 6500,
    totalRevenue: 5180000,
    totalExpenses: 1650000,
    netProfit: 3530000,
    profitMarginPercent: 68.1,
    expensesByCategory: {
      'Seeds & Fertilizer': 650000,
      'Labor & Irrigation': 520000,
      'Land Preparation & Machinery': 280000,
      'Transport & Packaging': 200000,
    },
  },
  {
    cropId: 'crop-3',
    farmerId: 'user-farmer-2',
    cropName: 'Jaffna Red Shallots',
    landAreaAcres: 1.8,
    totalYieldKg: 9200,
    yieldPerAcreKg: 5111,
    districtAverageYieldKg: 4600,
    totalRevenue: 3496000,
    totalExpenses: 1240000,
    netProfit: 2256000,
    profitMarginPercent: 64.5,
    expensesByCategory: {
      'Seeds & Fertilizer': 480000,
      'Labor & Irrigation': 410000,
      'Land Preparation & Machinery': 210000,
      'Transport & Packaging': 140000,
    },
  },
  {
    cropId: 'crop-4',
    farmerId: 'user-farmer-1',
    cropName: 'Ceylon Cinnamon Bark',
    landAreaAcres: 1.2,
    totalYieldKg: 4800,
    yieldPerAcreKg: 4000,
    districtAverageYieldKg: 3500,
    totalRevenue: 2880000,
    totalExpenses: 920000,
    netProfit: 1960000,
    profitMarginPercent: 68.1,
    expensesByCategory: {
      'Seeds & Fertilizer': 340000,
      'Labor & Irrigation': 310000,
      'Land Preparation & Machinery': 150000,
      'Transport & Packaging': 120000,
    },
  },
];

import { getStoredData, setStoredData, STORAGE_KEYS } from '../utils/storage';

const loadExpenses = (): ExpenseItem[] => {
  const stored = getStoredData<ExpenseItem[] | null>(STORAGE_KEYS.EXPENSES, null);
  if (stored) return stored;
  setStoredData(STORAGE_KEYS.EXPENSES, INITIAL_EXPENSES);
  return [...INITIAL_EXPENSES];
};

const loadCropSummaries = (): CropFinancialSummary[] => {
  const stored = getStoredData<CropFinancialSummary[] | null>(STORAGE_KEYS.CROP_SUMMARIES, null);
  if (stored) return stored;
  setStoredData(STORAGE_KEYS.CROP_SUMMARIES, INITIAL_CROP_SUMMARIES);
  return [...INITIAL_CROP_SUMMARIES];
};

export const farmerAnalyticsService = {
  async getFinancialOverview(farmerId?: string): Promise<FinancialOverview> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const allSummaries = loadCropSummaries();
    const summaries = farmerId
      ? allSummaries.filter((c) => c.farmerId === farmerId)
      : allSummaries;
    const totalRev = summaries.reduce((acc, c) => acc + c.totalRevenue, 0);
    const totalExp = summaries.reduce((acc, c) => acc + c.totalExpenses, 0);
    const netProf = totalRev - totalExp;
    const margin = totalRev > 0 ? Math.round((netProf / totalRev) * 1000) / 10 : 0;
    const totalYield = summaries.reduce((acc, c) => acc + c.totalYieldKg, 0);

    return {
      totalRevenue: totalRev,
      totalExpenses: totalExp,
      netProfit: netProf,
      overallProfitMarginPercent: margin,
      totalYieldKg: totalYield,
      activeCropsCount: summaries.length,
    };
  },

  async getCropSummaries(farmerId?: string): Promise<CropFinancialSummary[]> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const all = loadCropSummaries();
    return farmerId ? all.filter((c) => c.farmerId === farmerId) : all;
  },

  async getExpenseLogs(farmerId?: string): Promise<ExpenseItem[]> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const all = loadExpenses();
    return farmerId ? all.filter((e) => e.farmerId === farmerId) : all;
  },

  async addExpenseLog(data: {
    farmerId: string;
    cropId: string;
    cropName: string;
    category: ExpenseCategory;
    amount: number;
    notes?: string;
  }): Promise<ExpenseItem> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    if (data.amount <= 0) throw new Error('Expense amount must be greater than 0.');

    const storedExpenses = loadExpenses();
    const storedCropSummaries = loadCropSummaries();

    const newExp: ExpenseItem = {
      id: `exp-${Date.now()}`,
      farmerId: data.farmerId,
      cropId: data.cropId,
      cropName: data.cropName,
      category: data.category,
      amount: data.amount,
      date: new Date().toISOString().split('T')[0],
      notes: data.notes,
    };

    storedExpenses.unshift(newExp);
    setStoredData(STORAGE_KEYS.EXPENSES, storedExpenses);

    // Update farmer's matching crop summary expenses
    const summary = storedCropSummaries.find(
      (c) => c.farmerId === data.farmerId && (c.cropId === data.cropId || c.cropName === data.cropName)
    );
    if (summary) {
      summary.totalExpenses += data.amount;
      summary.netProfit = summary.totalRevenue - summary.totalExpenses;
      summary.profitMarginPercent = summary.totalRevenue > 0
        ? Math.round((summary.netProfit / summary.totalRevenue) * 1000) / 10
        : 0;
      summary.expensesByCategory[data.category] = (summary.expensesByCategory[data.category] || 0) + data.amount;
      setStoredData(STORAGE_KEYS.CROP_SUMMARIES, storedCropSummaries);
    }

    return newExp;
  }
};

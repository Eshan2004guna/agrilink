export type ExpenseCategory =
  | 'Seeds & Fertilizer'
  | 'Labor & Irrigation'
  | 'Land Preparation & Machinery'
  | 'Transport & Packaging';

export interface ExpenseItem {
  id: string;
  cropId: string;
  cropName: string;
  category: ExpenseCategory;
  amount: number; // LKR
  date: string;
  notes?: string;
}

export interface CropFinancialSummary {
  cropId: string;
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
    cropId: 'crop-1',
    cropName: 'Nuwara Eliya Carrots',
    category: 'Seeds & Fertilizer',
    amount: 75000,
    date: '2026-08-10',
    notes: 'Highland organic compost and imported seeds',
  },
  {
    id: 'exp-2',
    cropId: 'crop-1',
    cropName: 'Nuwara Eliya Carrots',
    category: 'Labor & Irrigation',
    amount: 60000,
    date: '2026-08-25',
    notes: 'Field weeding and sprinkler irrigation labor',
  },
  {
    id: 'exp-3',
    cropId: 'crop-1',
    cropName: 'Nuwara Eliya Carrots',
    category: 'Transport & Packaging',
    amount: 30000,
    date: '2026-09-02',
    notes: 'Transport to Colombo wholesale marketplace',
  },
  {
    id: 'exp-4',
    cropId: 'crop-2',
    cropName: 'Jaffna Red Shallots',
    category: 'Seeds & Fertilizer',
    amount: 90000,
    date: '2026-07-15',
    notes: 'Premium Jaffna seed bulbs',
  },
  {
    id: 'exp-5',
    cropId: 'crop-2',
    cropName: 'Jaffna Red Shallots',
    category: 'Labor & Irrigation',
    amount: 85000,
    date: '2026-08-12',
    notes: 'Harvesting and bulb drying labor',
  },
  {
    id: 'exp-6',
    cropId: 'crop-3',
    cropName: 'Matale Green Chili',
    category: 'Seeds & Fertilizer',
    amount: 45000,
    date: '2026-08-01',
    notes: 'Pest protection organic spray & fertilizer',
  },
];

const INITIAL_CROP_SUMMARIES: CropFinancialSummary[] = [
  {
    cropId: 'crop-1',
    cropName: 'Nuwara Eliya Carrots',
    landAreaAcres: 2.5,
    totalYieldKg: 18500,
    yieldPerAcreKg: 7400,
    districtAverageYieldKg: 6500,
    totalRevenue: 5180000, // 18,500 kg * 280 LKR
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
    cropId: 'crop-2',
    cropName: 'Jaffna Red Shallots',
    landAreaAcres: 1.8,
    totalYieldKg: 9200,
    yieldPerAcreKg: 5111,
    districtAverageYieldKg: 4600,
    totalRevenue: 3496000, // 9,200 kg * 380 LKR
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
    cropId: 'crop-3',
    cropName: 'Matale Green Chili',
    landAreaAcres: 1.2,
    totalYieldKg: 4800,
    yieldPerAcreKg: 4000,
    districtAverageYieldKg: 3500,
    totalRevenue: 2880000, // 4,800 kg * 600 LKR
    totalExpenses: 920000,
    netProfit: 1960000,
    profitMarginPercent: 68.0,
    expensesByCategory: {
      'Seeds & Fertilizer': 340000,
      'Labor & Irrigation': 310000,
      'Land Preparation & Machinery': 150000,
      'Transport & Packaging': 120000,
    },
  },
];

let storedExpenses: ExpenseItem[] = [...INITIAL_EXPENSES];
let storedCropSummaries: CropFinancialSummary[] = [...INITIAL_CROP_SUMMARIES];

export const farmerAnalyticsService = {
  async getFinancialOverview(): Promise<FinancialOverview> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const totalRev = storedCropSummaries.reduce((acc, c) => acc + c.totalRevenue, 0);
    const totalExp = storedCropSummaries.reduce((acc, c) => acc + c.totalExpenses, 0);
    const netProf = totalRev - totalExp;
    const margin = totalRev > 0 ? Math.round((netProf / totalRev) * 1000) / 10 : 0;
    const totalYield = storedCropSummaries.reduce((acc, c) => acc + c.totalYieldKg, 0);

    return {
      totalRevenue: totalRev,
      totalExpenses: totalExp,
      netProfit: netProf,
      overallProfitMarginPercent: margin,
      totalYieldKg: totalYield,
      activeCropsCount: storedCropSummaries.length,
    };
  },

  async getCropSummaries(): Promise<CropFinancialSummary[]> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    return [...storedCropSummaries];
  },

  async getExpenseLogs(): Promise<ExpenseItem[]> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    return [...storedExpenses];
  },

  async addExpenseLog(data: {
    cropId: string;
    cropName: string;
    category: ExpenseCategory;
    amount: number;
    notes?: string;
  }): Promise<ExpenseItem> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const newExp: ExpenseItem = {
      id: `exp-${Date.now()}`,
      cropId: data.cropId,
      cropName: data.cropName,
      category: data.category,
      amount: data.amount,
      date: new Date().toISOString().split('T')[0],
      notes: data.notes,
    };

    storedExpenses.unshift(newExp);

    // Update crop summary expenses
    const summary = storedCropSummaries.find((c) => c.cropId === data.cropId || c.cropName === data.cropName);
    if (summary) {
      summary.totalExpenses += data.amount;
      summary.netProfit = summary.totalRevenue - summary.totalExpenses;
      summary.profitMarginPercent = Math.round((summary.netProfit / summary.totalRevenue) * 1000) / 10;
      summary.expensesByCategory[data.category] = (summary.expensesByCategory[data.category] || 0) + data.amount;
    }

    return newExp;
  }
};

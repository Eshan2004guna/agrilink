import React, { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { useNotifications } from '../../context/NotificationContext';
import { farmerAnalyticsService, ExpenseCategory } from '../../services/farmerAnalyticsService';
import { DollarSign, CheckCircle2 } from 'lucide-react';

interface LogExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  crops: Array<{ id: string; name: string }>;
  onExpenseAdded: () => void;
}

export const LogExpenseModal: React.FC<LogExpenseModalProps> = ({
  isOpen,
  onClose,
  crops,
  onExpenseAdded,
}) => {
  const { showToast } = useNotifications();

  const [selectedCropId, setSelectedCropId] = useState(crops[0]?.id || '');

  useEffect(() => {
    if (isOpen && crops.length > 0 && !crops.some((c) => c.id === selectedCropId)) {
      setSelectedCropId(crops[0].id);
    }
  }, [isOpen, crops, selectedCropId]);
  const [category, setCategory] = useState<ExpenseCategory>('Seeds & Fertilizer');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories: ExpenseCategory[] = [
    'Seeds & Fertilizer',
    'Labor & Irrigation',
    'Land Preparation & Machinery',
    'Transport & Packaging',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      setError('Please enter a valid expense amount.');
      return;
    }

    const matchedCrop = crops.find((c) => c.id === selectedCropId);
    if(!matchedCrop){setError("Choose a crop you own.");return;}

    setIsLoading(true);
    setError(null);
    try {
      await farmerAnalyticsService.addExpenseLog({
              cropId: matchedCrop.id,
        category,
        amount: parseFloat(amount),
        notes,
      });

      showToast(`Expense of Rs. ${parseFloat(amount).toLocaleString()} recorded for ${matchedCrop.name}!`, 'success');
      setAmount('');
      setNotes('');
      onClose();
      onExpenseAdded();
    } catch (err: any) {
      setError(err.message || 'Failed to record expense log.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Log Crop Cultivation Expense" maxWidth="md">
      <form onSubmit={handleSubmit} className="space-y-4 py-1">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold">
            {error}
          </div>
        )}

        {/* Crop Select */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-slate-700">Target Crop Field</label>
          <div className="relative">
            <select
              value={selectedCropId}
              onChange={(e) => setSelectedCropId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              {crops.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Expense Category Select */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-slate-700">Expense Category</label>
          <div className="grid grid-cols-2 gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`p-2.5 rounded-xl border text-xs font-bold text-left transition-all ${
                  category === cat
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900 shadow-2xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Amount Input */}
        <Input
          label="Expense Amount (LKR)"
          type="number" min="0.01" step="0.01"
          placeholder="e.g. 45000"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          leftIcon={<DollarSign className="w-4 h-4 text-emerald-700" />}
          required
        />

        {/* Notes */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-slate-700">Expense Details / Receipt Notes</label>
          <textarea
            rows={2} maxLength={1000}
            placeholder="e.g. 50kg organic NPK fertilizer bags & drip line repairs"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full bg-emerald-700 hover:bg-emerald-800 shadow-md mt-2"
          isLoading={isLoading}
          disabled={!crops.length}
          rightIcon={<CheckCircle2 className="w-4 h-4" />}
        >
          Record Financial Expense
        </Button>
      </form>
    </Modal>
  );
};

import React, { useEffect, useState } from 'react';
import { marketPriceService, MarketPriceItem } from '../../services/marketPriceService';
import { activityLogService } from '../../services/activityLogService';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { SRI_LANKA_DISTRICTS } from '../../types';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { Modal } from '../../components/common/Modal';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { LoadingSpinner } from '../../components/feedback/LoadingSpinner';
import { TrendingUp, Plus, Edit, Trash2, Info } from 'lucide-react';

const HUBS: MarketPriceItem['economicCentre'][] = ['Dambulla', 'Keppetipola', 'Jaffna', 'Meegoda', 'Peliyagoda'];
const CATS: MarketPriceItem['cropCategory'][] = ['Vegetables', 'Rice & Grains', 'Spices', 'Fruits', 'Tea'];

export const MarketPriceManagementPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useNotifications();
  const [items, setItems] = useState<MarketPriceItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<MarketPriceItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MarketPriceItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [form, setForm] = useState({
    cropName: '',
    cropCategory: 'Vegetables' as MarketPriceItem['cropCategory'],
    unit: 'kg',
    economicCentre: 'Dambulla' as MarketPriceItem['economicCentre'],
    district: 'Nuwara Eliya',
    wholesalePrice: 300,
    retailMarketPrice: 360,
    agriLinkDirectPrice: 270,
    imageUrl: 'https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?auto=format&fit=crop&q=80&w=400',
  });

  const loadPrices = async () => {
    setIsLoading(true);
    try {
      const data = await marketPriceService.getMarketPrices();
      setItems(data);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPrices();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      cropName: '',
      cropCategory: 'Vegetables',
      unit: 'kg',
      economicCentre: 'Dambulla',
      district: 'Nuwara Eliya',
      wholesalePrice: 300,
      retailMarketPrice: 360,
      agriLinkDirectPrice: 270,
      imageUrl: 'https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?auto=format&fit=crop&q=80&w=400',
    });
    setIsModalOpen(true);
  };

  const openEdit = (item: MarketPriceItem) => {
    setEditing(item);
    setForm({
      cropName: item.cropName,
      cropCategory: item.cropCategory,
      unit: item.unit,
      economicCentre: item.economicCentre,
      district: item.district,
      wholesalePrice: item.wholesalePrice,
      retailMarketPrice: item.retailMarketPrice,
      agriLinkDirectPrice: item.agriLinkDirectPrice,
      imageUrl: item.imageUrl,
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.cropName.trim() || form.wholesalePrice <= 0 || form.agriLinkDirectPrice <= 0) {
      showToast('Please enter a valid crop name and positive LKR prices.', 'error');
      return;
    }
    setIsSaving(true);
    try {
      if (editing) {
        await marketPriceService.updateMarketPrice(editing.id, {
          ...form,
          cropName: form.cropName.trim(),
        });
        activityLogService.log({
          actorName: user ? `${user.firstName} ${user.lastName}` : 'Admin',
          actorRole: 'ADMIN',
          action: 'Updated market price',
          details: `${form.cropName} (${form.economicCentre}): Rs. ${form.wholesalePrice}/${form.unit}`,
          category: 'MARKET_PRICE',
        });
        showToast('Market price updated! Reflected on public Market Rates page.', 'success');
      } else {
        await marketPriceService.createMarketPrice({
          ...form,
          cropName: form.cropName.trim(),
          priceChange: 0,
          trend: 'STABLE',
        });
        activityLogService.log({
          actorName: user ? `${user.firstName} ${user.lastName}` : 'Admin',
          actorRole: 'ADMIN',
          action: 'Added market price',
          details: `${form.cropName} (${form.economicCentre}): Rs. ${form.wholesalePrice}/${form.unit}`,
          category: 'MARKET_PRICE',
        });
        showToast('New market rate entry added.', 'success');
      }
      setIsModalOpen(false);
      loadPrices();
    } catch (err: any) {
      showToast(err.message || 'Failed to save market price', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsSaving(true);
    try {
      await marketPriceService.deleteMarketPrice(deleteTarget.id);
      activityLogService.log({
        actorName: user ? `${user.firstName} ${user.lastName}` : 'Admin',
        actorRole: 'ADMIN',
        action: 'Deleted market price',
        details: `${deleteTarget.cropName} (${deleteTarget.economicCentre})`,
        category: 'MARKET_PRICE',
      });
      showToast('Market price entry removed.', 'info');
      setDeleteTarget(null);
      loadPrices();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-emerald-700" />
            <span>Market Price Management</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Maintain Sri Lankan Economic Centre reference rates displayed in the Market Ticker and Rates Index.
          </p>
        </div>
        <Button variant="primary" onClick={openCreate} leftIcon={<Plus className="w-4 h-4" />}>
          Add Commodity Rate
        </Button>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900 flex items-center gap-2">
        <Info className="w-4 h-4 shrink-0" />
        <span>Entries edited here are tagged as <strong>Manual Entry</strong> and stored locally until a live government/market API is connected.</span>
      </div>

      {isLoading ? (
        <LoadingSpinner fullPage={false} message="Loading market prices..." />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase">
                <th className="pb-3 pr-4">Commodity</th>
                <th className="pb-3 pr-4">Economic Hub</th>
                <th className="pb-3 pr-4">Wholesale (LKR)</th>
                <th className="pb-3 pr-4">AgriLink Direct</th>
                <th className="pb-3 pr-4">Source</th>
                <th className="pb-3 pr-4">Updated</th>
                <th className="pb-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="py-3.5 pr-4 font-bold text-slate-900">
                    {item.cropName}
                    <span className="block text-[11px] font-normal text-slate-400">{item.cropCategory} · {item.district}</span>
                  </td>
                  <td className="py-3.5 pr-4 font-medium text-slate-700">{item.economicCentre}</td>
                  <td className="py-3.5 pr-4 font-extrabold text-slate-900">Rs. {item.wholesalePrice} /{item.unit}</td>
                  <td className="py-3.5 pr-4 font-extrabold text-emerald-700">Rs. {item.agriLinkDirectPrice} /{item.unit}</td>
                  <td className="py-3.5 pr-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${item.source === 'MANUAL_ADMIN' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}`}>
                      {item.source === 'MANUAL_ADMIN' ? 'Manual' : 'Simulated'}
                    </span>
                  </td>
                  <td className="py-3.5 pr-4 text-slate-500">{item.updatedAt}</td>
                  <td className="py-3.5 text-right whitespace-nowrap">
                    <button onClick={() => openEdit(item)} className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg mr-1 cursor-pointer" title="Edit Rate">
                      <Edit className="w-4 h-4" />
                    </button>
                    <button onClick={() => setDeleteTarget(item)} className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer" title="Delete Rate">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editing ? 'Edit Market Rate' : 'Add Market Rate'} maxWidth="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Commodity / Crop Name" value={form.cropName} onChange={(e) => setForm({ ...form, cropName: e.target.value })} required />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select label="Category" value={form.cropCategory} onChange={(e) => setForm({ ...form, cropCategory: e.target.value as MarketPriceItem['cropCategory'] })} options={CATS} />
            <Select label="Economic Centre" value={form.economicCentre} onChange={(e) => setForm({ ...form, economicCentre: e.target.value as MarketPriceItem['economicCentre'] })} options={HUBS} />
            <Select label="Origin District" value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} options={[...SRI_LANKA_DISTRICTS]} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Input label="Wholesale (Rs.)" type="number" min="1" value={form.wholesalePrice} onChange={(e) => setForm({ ...form, wholesalePrice: Number(e.target.value) })} required />
            <Input label="Retail (Rs.)" type="number" min="1" value={form.retailMarketPrice} onChange={(e) => setForm({ ...form, retailMarketPrice: Number(e.target.value) })} required />
            <Input label="AgriLink (Rs.)" type="number" min="1" value={form.agriLinkDirectPrice} onChange={(e) => setForm({ ...form, agriLinkDirectPrice: Number(e.target.value) })} required />
            <Input label="Unit" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} required />
          </div>
          <Input label="Thumbnail Image URL" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} />
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" isLoading={isSaving}>Save Rate</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Market Price Entry"
        message={`Remove "${deleteTarget?.cropName}" (${deleteTarget?.economicCentre}) from the reference price index?`}
        isLoading={isSaving}
      />
    </div>
  );
};

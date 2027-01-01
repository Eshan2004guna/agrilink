import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { productService } from '../../services/productService';
import { farmService } from '../../services/farmService';
import { categoryService } from '../../services/categoryService';
import { Farm, ProductStatus } from '../../types';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { Button } from '../../components/common/Button';
import { LoadingSpinner } from '../../components/feedback/LoadingSpinner';
import { useNotifications } from '../../context/NotificationContext';
import { ArrowLeft, Image as ImageIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const EditProductPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useNotifications();

  const [farms, setFarms] = useState<Farm[]>([]);
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [moderationHidden, setModerationHidden] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: 'Vegetables',
    price: 250,
    availableQuantity: 100,
    unit: 'kg',
    farmId: '',
    imageUrl: '',
    status: 'AVAILABLE' as ProductStatus,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const loadDetails = async () => {
      if (!id || !user) return;
      setIsLoading(true);
      setLoadError('');
      try {
        const [prod, farmList, cats] = await Promise.all([
          productService.getFarmerProductById(id),
          farmService.getFarms(user.id),
          categoryService.getCategories(),
        ]);
        setFarms(farmList);
        setCategoryOptions(cats.map((c) => c.name));
        if (!prod || prod.farmerId !== user.id) {
          setNotFound(true);
        } else {
          setNotFound(false);
          setModerationHidden(Boolean(prod.moderationHidden));
          setFormData({
            name: prod.name,
            description: prod.description,
            category: cats.some(c => c.name === prod.category) ? prod.category : '',
            price: prod.price,
            availableQuantity: prod.availableQuantity,
            unit: prod.unit,
            farmId: prod.farmId,
            imageUrl: prod.imageUrls[0] || '',
            status: prod.status,
          });
        }
      } catch (err) {
        setCategoryOptions([]);
        setLoadError(err instanceof Error ? err.message : 'Unable to load product and categories');
      } finally {
        setIsLoading(false);
      }
    };
    loadDetails();
  }, [id, user]);

  if (isLoading) {
    return <LoadingSpinner fullPage message="Loading product information..." />;
  }

  if (loadError) {
    return <div role="alert" className="p-6 space-y-3 text-center">
      <p className="text-sm text-red-700">{loadError}</p>
      <Button variant="outline" onClick={() => navigate('/farmer/products')}>Back to My Products</Button>
    </div>;
  }

  if (notFound) {
    return (
      <div className="max-w-xl mx-auto py-12 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Product Not Found</h2>
        <p className="text-xs text-slate-500">This product does not exist or you do not have permission to edit it.</p>
        <Button variant="outline" onClick={() => navigate('/farmer/products')}>
          Back to My Products
        </Button>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;

    const newErrors: Record<string, string> = {};
    if (!categoryOptions.includes(formData.category)) newErrors.category = 'Select an existing category';
    if (!formData.name.trim()) newErrors.name = 'Product name is required';
    if (formData.price <= 0) newErrors.price = 'Price must be greater than 0';
    if (formData.availableQuantity < 0) newErrors.availableQuantity = 'Quantity cannot be negative';

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSaving(true);
    try {
      await productService.updateProduct(id, {
        name: formData.name,
        description: formData.description,
        category: formData.category,
        price: Number(formData.price),
        availableQuantity: Number(formData.availableQuantity),
        unit: formData.unit,
        farmId: formData.farmId,
        imageUrls: [formData.imageUrl],
        status: formData.status,
      });

      showToast('Product updated successfully!', 'success');
      navigate('/farmer/products');
    } catch (err: any) {
      showToast(err.message || 'Failed to update product', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <button
        onClick={() => navigate('/farmer/products')}
        className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-emerald-700 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Cancel & Return</span>
      </button>

      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-2xs space-y-6">
        <div className="border-b border-slate-100 pb-4">
          <h1 className="text-2xl font-extrabold text-slate-900">Edit Product Listing</h1>
          <p className="text-xs text-slate-500">Update price, stock, and descriptions.</p>
        </div>

        {moderationHidden && <p role="alert" className="text-sm text-amber-800">This listing is hidden by an administrator and remains hidden until restored by an administrator.</p>}
        <form onSubmit={handleSubmit} className="space-y-5">
          <Input
            label="Product Name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            error={errors.name}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Select Origin Farm"
              value={formData.farmId}
              onChange={(e) => setFormData({ ...formData, farmId: e.target.value })}
              options={farms.map((f) => ({ value: f.id, label: f.name }))}
            />
            <Select
              label="Category"
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              options={[{ value: '', label: 'Select category' }, ...categoryOptions]}
              error={errors.category}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input
              label="Price (Rs. LKR)"
              type="number"
              min="0.01"
              step="0.01"
              value={formData.price}
              onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
              required
            />
            <Input
              label="Available Stock"
              type="number"
              step="0.001"
              min="0"
              value={formData.availableQuantity}
              onChange={(e) => setFormData({ ...formData, availableQuantity: Number(e.target.value) })}
              required
            />
            <Select
              label="Unit"
              value={formData.unit}
              onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
              options={['kg', 'Packs', 'Pieces', 'Metric Tons', 'Bundles']}
            />
            <Select
              label="Listing Status"
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as ProductStatus })}
              options={['AVAILABLE', 'OUT_OF_STOCK', 'ARCHIVED']}
            />
          </div>

          <div className="space-y-1">
            <label className="block text-sm font-semibold text-slate-700">Description</label>
            <textarea
              rows={3}
              className="block w-full rounded-lg border border-slate-300 p-3 text-sm focus:ring-2 focus:ring-emerald-600 outline-none"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>

          <Input
            label="Product Image URL"
            value={formData.imageUrl}
            onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
            leftIcon={<ImageIcon className="w-4 h-4" />}
          />

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => navigate('/farmer/products')}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={isSaving} disabled={categoryOptions.length === 0} className="bg-emerald-700 hover:bg-emerald-800">
              Save Changes
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

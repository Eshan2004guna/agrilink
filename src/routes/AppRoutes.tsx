import React, { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import { MainLayout } from '../layouts/MainLayout';
import { FarmerLayout } from '../layouts/FarmerLayout';
import { BuyerLayout } from '../layouts/BuyerLayout';
import { AdminLayout } from '../layouts/AdminLayout';
import { ProtectedRoute } from './ProtectedRoute';
import { RoleRoute } from './RoleRoute';
import { LoadingSpinner } from '../components/feedback/LoadingSpinner';

// Eager public entry page for fast initial paint
import { HomePage } from '../pages/public/HomePage';

// Lazy-loaded Public Pages
const AboutPage = lazy(() => import('../pages/public/AboutPage').then((m) => ({ default: m.AboutPage })));
const MarketplacePage = lazy(() => import('../pages/public/MarketplacePage').then((m) => ({ default: m.MarketplacePage })));
const ProductDetailsPage = lazy(() => import('../pages/public/ProductDetailsPage').then((m) => ({ default: m.ProductDetailsPage })));
const MarketPricesPage = lazy(() => import('../pages/public/MarketPricesPage').then((m) => ({ default: m.MarketPricesPage })));
const LoginPage = lazy(() => import('../pages/public/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('../pages/public/RegisterPage').then((m) => ({ default: m.RegisterPage })));

// Lazy-loaded Common User Pages
const ShoppingCartPage = lazy(() => import('../pages/buyer/ShoppingCartPage').then((m) => ({ default: m.ShoppingCartPage })));
const CheckoutPage = lazy(() => import('../pages/buyer/CheckoutPage').then((m) => ({ default: m.CheckoutPage })));
const NotificationsPage = lazy(() => import('../pages/common/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const ProfilePage = lazy(() => import('../pages/common/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const ChangePasswordPage = lazy(() => import('../pages/common/ChangePasswordPage').then((m) => ({ default: m.ChangePasswordPage })));

// Lazy-loaded Farmer Pages
const FarmerDashboardPage = lazy(() => import('../pages/farmer/FarmerDashboardPage').then((m) => ({ default: m.FarmerDashboardPage })));
const MyFarmsPage = lazy(() => import('../pages/farmer/MyFarmsPage').then((m) => ({ default: m.MyFarmsPage })));
const AddFarmPage = lazy(() => import('../pages/farmer/AddFarmPage').then((m) => ({ default: m.AddFarmPage })));
const FarmDetailsPage = lazy(() => import('../pages/farmer/FarmDetailsPage').then((m) => ({ default: m.FarmDetailsPage })));
const EditFarmPage = lazy(() => import('../pages/farmer/EditFarmPage').then((m) => ({ default: m.EditFarmPage })));
const MyCropsPage = lazy(() => import('../pages/farmer/MyCropsPage').then((m) => ({ default: m.MyCropsPage })));
const AddCropPage = lazy(() => import('../pages/farmer/AddCropPage').then((m) => ({ default: m.AddCropPage })));
const MyProductsPage = lazy(() => import('../pages/farmer/MyProductsPage').then((m) => ({ default: m.MyProductsPage })));
const AddProductPage = lazy(() => import('../pages/farmer/AddProductPage').then((m) => ({ default: m.AddProductPage })));
const EditProductPage = lazy(() => import('../pages/farmer/EditProductPage').then((m) => ({ default: m.EditProductPage })));
const FarmerOrdersPage = lazy(() => import('../pages/farmer/FarmerOrdersPage').then((m) => ({ default: m.FarmerOrdersPage })));
const FarmerOrderDetailsPage = lazy(() => import('../pages/farmer/FarmerOrderDetailsPage').then((m) => ({ default: m.FarmerOrderDetailsPage })));
const FarmerAnalyticsPage = lazy(() => import('../pages/farmer/FarmerAnalyticsPage').then((m) => ({ default: m.FarmerAnalyticsPage })));

// Lazy-loaded Buyer Pages
const BuyerDashboardPage = lazy(() => import('../pages/buyer/BuyerDashboardPage').then((m) => ({ default: m.BuyerDashboardPage })));
const BuyerOrdersPage = lazy(() => import('../pages/buyer/BuyerOrdersPage').then((m) => ({ default: m.BuyerOrdersPage })));
const BuyerOrderDetailsPage = lazy(() => import('../pages/buyer/BuyerOrderDetailsPage').then((m) => ({ default: m.BuyerOrderDetailsPage })));

// Lazy-loaded Admin Pages
const AdminDashboardPage = lazy(() => import('../pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })));
const UserManagementPage = lazy(() => import('../pages/admin/UserManagementPage').then((m) => ({ default: m.UserManagementPage })));
const ProductManagementPage = lazy(() => import('../pages/admin/ProductManagementPage').then((m) => ({ default: m.ProductManagementPage })));
const CategoryManagementPage = lazy(() => import('../pages/admin/CategoryManagementPage').then((m) => ({ default: m.CategoryManagementPage })));
const AdminOrderManagementPage = lazy(() => import('../pages/admin/AdminOrderManagementPage').then((m) => ({ default: m.AdminOrderManagementPage })));
const MarketPriceManagementPage = lazy(() => import('../pages/admin/MarketPriceManagementPage').then((m) => ({ default: m.MarketPriceManagementPage })));
const ActivityLogPage = lazy(() => import('../pages/admin/ActivityLogPage').then((m) => ({ default: m.ActivityLogPage })));

// Lazy-loaded Error Pages
const NotFoundPage = lazy(() => import('../pages/error/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));
const ForbiddenPage = lazy(() => import('../pages/error/ForbiddenPage').then((m) => ({ default: m.ForbiddenPage })));
const ServerErrorPage = lazy(() => import('../pages/error/ServerErrorPage').then((m) => ({ default: m.ServerErrorPage })));

export const AppRoutes: React.FC = () => {
  return (
    <Suspense fallback={<LoadingSpinner fullPage message="Loading page..." />}>
      <Routes>
        {/* Public Pages inside MainLayout */}
        <Route element={<MainLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/market-prices" element={<MarketPricesPage />} />
          <Route path="/marketplace" element={<ProtectedRoute allowedRoles={['BUYER']}><MarketplacePage /></ProtectedRoute>} />
          <Route path="/marketplace/:id" element={<ProtectedRoute allowedRoles={['BUYER', 'FARMER', 'ADMIN']}><ProductDetailsPage /></ProtectedRoute>} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/cart" element={<ShoppingCartPage />} />

          {/* Common Protected User Pages */}
          <Route path="/checkout" element={<ProtectedRoute allowedRoles={['BUYER']}><CheckoutPage /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/profile/change-password" element={<ProtectedRoute><ChangePasswordPage /></ProtectedRoute>} />

          {/* Error Pages */}
          <Route path="/403" element={<ForbiddenPage />} />
          <Route path="/500" element={<ServerErrorPage />} />
        </Route>

        {/* FARMER Portal Layout */}
        <Route
          element={
            <RoleRoute allowedRoles={['FARMER']}>
              <FarmerLayout />
            </RoleRoute>
          }
        >
          <Route path="/farmer/dashboard" element={<FarmerDashboardPage />} />
          <Route path="/farmer/farms" element={<MyFarmsPage />} />
          <Route path="/farmer/farms/new" element={<AddFarmPage />} />
          <Route path="/farmer/farms/:id" element={<FarmDetailsPage />} />
          <Route path="/farmer/farms/:id/edit" element={<EditFarmPage />} />
          <Route path="/farmer/crops" element={<MyCropsPage />} />
          <Route path="/farmer/crops/new" element={<AddCropPage />} />
          <Route path="/farmer/products" element={<MyProductsPage />} />
          <Route path="/farmer/products/new" element={<AddProductPage />} />
          <Route path="/farmer/products/:id/edit" element={<EditProductPage />} />
          <Route path="/farmer/analytics" element={<FarmerAnalyticsPage />} />
          <Route path="/farmer/orders" element={<FarmerOrdersPage />} />
          <Route path="/farmer/orders/:id" element={<FarmerOrderDetailsPage />} />
        </Route>

        {/* BUYER Portal Layout */}
        <Route
          element={
            <RoleRoute allowedRoles={['BUYER']}>
              <BuyerLayout />
            </RoleRoute>
          }
        >
          <Route path="/buyer/dashboard" element={<BuyerDashboardPage />} />
          <Route path="/buyer/orders" element={<BuyerOrdersPage />} />
          <Route path="/buyer/orders/:id" element={<BuyerOrderDetailsPage />} />
        </Route>

        {/* ADMIN Portal Layout */}
        <Route
          element={
            <RoleRoute allowedRoles={['ADMIN']}>
              <AdminLayout />
            </RoleRoute>
          }
        >
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route path="/admin/users" element={<UserManagementPage />} />
          <Route path="/admin/products" element={<ProductManagementPage />} />
          <Route path="/admin/categories" element={<CategoryManagementPage />} />
          <Route path="/admin/orders" element={<AdminOrderManagementPage />} />
          <Route path="/admin/market-prices" element={<MarketPriceManagementPage />} />
          <Route path="/admin/activity" element={<ActivityLogPage />} />
        </Route>

        {/* Catch-all 404 Route */}
        <Route path="*" element={<MainLayout />}>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
};

import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import {
  LayoutDashboard,
  Tractor,
  Sprout,
  Package,
  ShoppingBag,
  Bell,
  User as UserIcon,
  LogOut,
  Users,
  BarChart3,
  ShoppingCart,
  Store,
  Layers,
  ShieldAlert,
  TrendingUp,
  Activity
} from 'lucide-react';

interface SidebarProps {
  role: 'FARMER' | 'BUYER' | 'ADMIN';
  variant?: 'sidebar' | 'mobile-bar';
}

interface SidebarLink {
  name: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({ role, variant = 'sidebar' }) => {
  const { logout } = useAuth();
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();

  const isLinkActive = (linkPath: string) => {
    const [targetPath, targetQuery] = linkPath.split('?');
    if (targetQuery) {
      return location.pathname === targetPath && location.search === `?${targetQuery}`;
    }
    return location.pathname === targetPath && (!location.search || targetPath !== '/admin/users');
  };

  const handleLogout = async () => {
    await logout();
    window.location.replace('/');
  };

  const farmerLinks: SidebarLink[] = [
    { name: 'Dashboard', path: '/farmer/dashboard', icon: LayoutDashboard },
    { name: 'My Farms', path: '/farmer/farms', icon: Tractor },
    { name: 'My Crops', path: '/farmer/crops', icon: Sprout },
    { name: 'My Products', path: '/farmer/products', icon: Package },
    { name: 'Yield & Analytics', path: '/farmer/analytics', icon: BarChart3 },
    { name: 'Orders', path: '/farmer/orders', icon: ShoppingBag },
    { name: 'Market Rates', path: '/market-prices', icon: TrendingUp },
    { name: 'Notifications', path: '/notifications', icon: Bell, badge: unreadCount },
    { name: 'Profile', path: '/profile', icon: UserIcon },
  ];

  const buyerLinks: SidebarLink[] = [
    { name: 'Dashboard', path: '/buyer/dashboard', icon: LayoutDashboard },
    { name: 'Marketplace', path: '/marketplace', icon: Store },
    { name: 'My Cart', path: '/cart', icon: ShoppingCart },
    { name: 'My Orders', path: '/buyer/orders', icon: ShoppingBag },
    { name: 'Market Rates', path: '/market-prices', icon: TrendingUp },
    { name: 'Notifications', path: '/notifications', icon: Bell, badge: unreadCount },
    { name: 'Profile', path: '/profile', icon: UserIcon },
  ];

  const adminLinks: SidebarLink[] = [
    { name: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
    { name: 'Users', path: '/admin/users', icon: Users },
    { name: 'Farmers', path: '/admin/users?role=FARMER', icon: Tractor },
    { name: 'Buyers', path: '/admin/users?role=BUYER', icon: UserIcon },
    { name: 'Products', path: '/admin/products', icon: Package },
    { name: 'Categories', path: '/admin/categories', icon: Layers },
    { name: 'Orders', path: '/admin/orders', icon: ShoppingBag },
    { name: 'Market Rates', path: '/admin/market-prices', icon: TrendingUp },
    { name: 'Activity Log', path: '/admin/activity', icon: Activity },
    { name: 'Profile', path: '/profile', icon: UserIcon },
  ];

  const links = role === 'FARMER' ? farmerLinks : role === 'ADMIN' ? adminLinks : buyerLinks;

  if (variant === 'mobile-bar') {
    return (
      <nav
        aria-label={`${role} portal navigation`}
        className="lg:hidden sticky top-16 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 py-2.5 overflow-x-auto no-scrollbar"
      >
        <div className="flex items-center gap-2 min-w-max">
          {links.map((link) => {
            const Icon = link.icon;
            const active = isLinkActive(link.path);
            return (
              <Link
                key={link.name}
                to={link.path}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{link.name}</span>
                {link.badge !== undefined && link.badge > 0 ? (
                  <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                    {link.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      </nav>
    );
  }

  return (
    <aside className="w-64 xl:w-72 bg-white border-r border-slate-200 min-h-[calc(100vh-4rem)] flex flex-col justify-between p-5 shrink-0">
      <div className="space-y-6">
        {/* Role Header Badge */}
        <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold text-white shadow-xs shrink-0 ${
              role === 'FARMER'
                ? 'bg-emerald-700'
                : role === 'ADMIN'
                ? 'bg-purple-700'
                : 'bg-blue-600'
            }`}
          >
            {role === 'FARMER' ? (
              <Tractor className="w-5 h-5" />
            ) : role === 'ADMIN' ? (
              <ShieldAlert className="w-5 h-5" />
            ) : (
              <ShoppingCart className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Workspace</h4>
            <p className="text-sm font-bold text-slate-800 truncate">{role} Portal</p>
          </div>
        </div>

        {/* Links Navigation */}
        <nav aria-label={`${role} sidebar navigation`} className="space-y-1">
          {links.map((link) => {
            const Icon = link.icon;
            const active = isLinkActive(link.path);
            return (
              <Link
                key={link.name}
                to={link.path}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-emerald-700 text-white shadow-sm font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4.5 h-4.5 shrink-0" />
                  <span className="truncate">{link.name}</span>
                </div>
                {link.badge !== undefined && link.badge > 0 ? (
                  <span className="bg-amber-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full">
                    {link.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer Logout Button */}
      <div className="pt-4 border-t border-slate-100">
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
        >
          <LogOut className="w-4.5 h-4.5" />
          <span>Log Out</span>
        </button>
      </div>
    </aside>
  );
};

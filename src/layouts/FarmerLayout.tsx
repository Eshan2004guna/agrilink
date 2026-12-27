import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/common/Navbar';
import { Sidebar } from '../components/common/Sidebar';
import { Footer } from '../components/common/Footer';
import { ToastContainer } from '../components/feedback/ToastContainer';

export const FarmerLayout: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar />
      <Sidebar role="FARMER" variant="mobile-bar" />
      <div className="flex-1 flex w-full">
        <div className="hidden lg:block shrink-0">
          <Sidebar role="FARMER" />
        </div>
        <main className="flex-1 w-full p-4 sm:p-6 lg:p-8 xl:p-10 min-w-0">
          <div className="w-full max-w-[1600px] mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
      <Footer />
      <ToastContainer />
    </div>
  );
};

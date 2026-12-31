import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { I18nProvider } from './utils/i18n';
import { SplashScreen } from './components/auth/SplashScreen';
import { LoginScreen } from './components/auth/LoginScreen';
import { PinLockScreen } from './components/PinLockScreen';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/ui/ToastContainer';
import { DashboardView } from './modules/DashboardView';
import { PurchasesView } from './modules/PurchasesView';
import { ProductsView } from './modules/ProductsView';
import { InventoryView } from './modules/InventoryView';
import { SalesView } from './modules/SalesView';
import { CustomersView } from './modules/CustomersView';
import { AreasView } from './modules/AreasView';
import { SuppliersView } from './modules/SuppliersView';
import { PaymentsView } from './modules/PaymentsView';
import { ExpensesView } from './modules/ExpensesView';
import { ProfitLossView } from './modules/ProfitLossView';
import { ReportsView } from './modules/ReportsView';
import { NotificationsView } from './modules/NotificationsView';
import { SettingsView } from './modules/SettingsView';
import { MoreView } from './modules/MoreView';
import { QuantityCalcView } from './modules/QuantityCalcView';

const AppRouter: React.FC = () => {
  const { isLoading, currentUser, activeModule, state, logout } = useApp();
  const [showSplash, setShowSplash] = useState(true);
  const [pinUnlocked, setPinUnlocked] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 400);
    return () => clearTimeout(timer);
  }, []);

  // Allow Settings -> "Lock Now" to re-lock the app immediately (and "Save PIN" to stay unlocked)
  useEffect(() => {
    const onLock = () => setPinUnlocked(false);
    const onUnlock = () => setPinUnlocked(true);
    window.addEventListener('smart-shop-lock', onLock);
    window.addEventListener('smart-shop-unlock', onUnlock);
    return () => {
      window.removeEventListener('smart-shop-lock', onLock);
      window.removeEventListener('smart-shop-unlock', onUnlock);
    };
  }, []);

  // Reset PIN prompt if user signs out so logging in via password doesn't double-prompt
  useEffect(() => {
    if (!currentUser) setPinUnlocked(true);
  }, [currentUser]);

  if (showSplash || isLoading) {
    return <SplashScreen />;
  }

  if (!currentUser) {
    return (
      <>
        <LoginScreen />
        <ToastContainer />
      </>
    );
  }

  if (state.settings.appPinHash && !pinUnlocked) {
    return (
      <>
        <PinLockScreen
          shopName={state.businessProfile.shopName}
          pinHash={state.settings.appPinHash}
          onUnlock={() => setPinUnlocked(true)}
          onForgotPin={() => {
            setPinUnlocked(false);
            logout();
          }}
        />
        <ToastContainer />
      </>
    );
  }

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardView />;
      case 'purchases':
        return <PurchasesView />;
      case 'products':
        return <ProductsView />;
      case 'inventory':
        return <InventoryView />;
      case 'sales':
        return <SalesView />;
      case 'customers':
        return <CustomersView />;
      case 'areas':
        return <AreasView />;
      case 'suppliers':
        return <SuppliersView />;
      case 'payments':
        return <PaymentsView />;
      case 'expenses':
        return <ExpensesView />;
      case 'pnl':
        return <ProfitLossView />;
      case 'reports':
        return <ReportsView />;
      case 'notifications':
        return <NotificationsView />;
      case 'calculator':
        return <QuantityCalcView />;
      case 'settings':
        return <SettingsView />;
      case 'more':
        return <MoreView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <AppShell>
      {renderModule()}
      <ToastContainer />
    </AppShell>
  );
};

export function App() {
  return (
    <I18nProvider>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </I18nProvider>
  );
}

export default App;

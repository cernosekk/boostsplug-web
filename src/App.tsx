import { useEffect, useState } from 'react';
import { IconBox, IconClock, IconGrid, IconKey, IconMenu, IconOrders, IconSettings, IconUsers, IconX } from './icons';
import CustomersPage from './pages/CustomersPage';
import LicensesPage from './pages/LicensesPage';
import OrdersPage from './pages/OrdersPage';
import OverviewPage from './pages/OverviewPage';
import ProductsPage from './pages/ProductsPage';
import SettingsPage from './pages/SettingsPage';
import Storefront from './pages/Storefront';
import SubscriptionsPage from './pages/SubscriptionsPage';
import { Link, RouterProvider, useRouter } from './router';
import { SettingsProvider, useSettings } from './settings';
import { ToastProvider } from './toast';

const NAV = [
  { to: '/', label: 'Overview', Icon: IconGrid, match: (pathname: string) => pathname === '/' },
  { to: '/products', label: 'Products', Icon: IconBox, match: (pathname: string) => pathname.startsWith('/products') },
  { to: '/orders', label: 'Orders', Icon: IconOrders, match: (pathname: string) => pathname.startsWith('/orders') },
  { to: '/licenses', label: 'Licenses', Icon: IconKey, match: (pathname: string) => pathname.startsWith('/licenses') },
  {
    to: '/subscriptions',
    label: 'Subscriptions',
    Icon: IconClock,
    match: (pathname: string) => pathname.startsWith('/subscriptions'),
  },
  { to: '/customers', label: 'Customers', Icon: IconUsers, match: (pathname: string) => pathname.startsWith('/customers') },
];

const SYSTEM_NAV = [
  {
    to: '/settings',
    label: 'Settings',
    Icon: IconSettings,
    match: (pathname: string) => pathname.startsWith('/settings'),
  },
];

const TITLES: Record<string, string> = {
  '/': 'Overview',
  '/products': 'Products',
  '/orders': 'Orders',
  '/licenses': 'Licenses',
  '/subscriptions': 'Subscriptions',
  '/customers': 'Customers',
  '/settings': 'Settings',
};

function Shell() {
  const { pathname } = useRouter();
  const { settings } = useSettings();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  const title = TITLES[pathname] ?? 'Overview';
  useEffect(() => {
    document.title = `${title} · Clenz Admin`;
  }, [title]);

  let page = <OverviewPage />;
  if (pathname === '/products') page = <ProductsPage />;
  else if (pathname === '/orders') page = <OrdersPage />;
  else if (pathname === '/licenses') page = <LicensesPage />;
  else if (pathname === '/subscriptions') page = <SubscriptionsPage />;
  else if (pathname === '/customers') page = <CustomersPage />;
  else if (pathname === '/settings') page = <SettingsPage />;

  const storeName = settings?.store.name || 'Clenz Store';
  const storeDomain = settings ? settings.store.domain : 'clenz.cc';

  return (
    <div className="app">
      <aside className={`sidebar${menuOpen ? ' open' : ''}`} aria-label="Sidebar">
        <div className="side-head">
          <Link to="/" className="brand" aria-label="Clenz admin home">
            <img src="/img/clenz-logo.png" alt="" width={30} height={30} />
            <span className="brand-name">CLENZ</span>
            <span className="brand-tag">Seller</span>
          </Link>
          <button
            type="button"
            className="side-close"
            aria-label="Close navigation"
            onClick={() => setMenuOpen(false)}
          >
            <IconX size={18} />
          </button>
        </div>

        <div className="side-store">
          <span className="store-av">CL</span>
          <div className="store-meta">
            <b>{storeName}</b>
            <small>{storeDomain ? `${storeDomain} · EUR` : 'EUR'}</small>
          </div>
          <span className="store-dot" title="Store online" />
        </div>

        <nav className="side-nav" aria-label="Store admin">
          <p className="side-label">Store</p>
          <div className="side-group">
            {NAV.map((item) => {
              const active = item.match(pathname);
              const Icon = item.Icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`nav-item${active ? ' on' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>

          <p className="side-label side-label-gap">System</p>
          <div className="side-group">
            {SYSTEM_NAV.map((item) => {
              const active = item.match(pathname);
              const Icon = item.Icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`nav-item${active ? ' on' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="side-foot">
          <div className="owner">
            <span className="owner-av">K</span>
            <div className="owner-meta">
              <b>kwert</b>
              <small>Store owner</small>
            </div>
          </div>
        </div>
      </aside>

      {menuOpen ? (
        <button
          type="button"
          className="side-scrim"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}

      <div className="main">
        <header className="mobile-bar">
          <button
            type="button"
            className="mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMenuOpen(true)}
          >
            <IconMenu size={20} />
          </button>
          <Link to="/" className="mobile-brand">
            <img src="/img/clenz-logo.png" alt="" width={26} height={26} />
            <span>CLENZ</span>
          </Link>
          <span className="brand-tag">Seller</span>
        </header>
        <main className="page">{page}</main>
      </div>
    </div>
  );
}

function Root() {
  const { pathname } = useRouter();
  const isStorefront =
    pathname === '/card' ||
    pathname === '/checkout' ||
    pathname.startsWith('/order/') ||
    pathname.startsWith('/delivered/');
  return isStorefront ? <Storefront /> : <Shell />;
}

export default function App() {
  return (
    <RouterProvider>
      <ToastProvider>
        <SettingsProvider>
          <Root />
        </SettingsProvider>
      </ToastProvider>
    </RouterProvider>
  );
}

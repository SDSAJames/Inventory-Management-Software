import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { appRoutes, currentAppRoute } from '../appRoutes';
import { useAuth } from '../hooks/useAuth';
import { useDb } from '../hooks/useDb';
import { isMesEquipment } from '../lib/equipmentSchema';
import { currentTravelerCount } from '../lib/travelerMetrics';
import { APP_VERSION } from '../lib/constants';
import BrandLogo from './BrandLogo';

const NAV_ICONS = {
  '/backups': <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M2 5h12v9H2zM1 2h14v3H1zM6 8h4" /></svg>,
  '/users': <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="6" cy="5" r="2.5" /><path d="M1 14v-1a5 5 0 0 1 10 0v1M11 2.5a2.5 2.5 0 0 1 0 5M12 10a4 4 0 0 1 3 4" /></svg>,
  '/': (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor">
        <path d="M1 2.5A1.5 1.5 0 0 1 2.5 1h3A1.5 1.5 0 0 1 7 2.5v3A1.5 1.5 0 0 1 5.5 7h-3A1.5 1.5 0 0 1 1 5.5v-3zm8 0A1.5 1.5 0 0 1 10.5 1h3A1.5 1.5 0 0 1 15 2.5v3A1.5 1.5 0 0 1 13.5 7h-3A1.5 1.5 0 0 1 9 5.5v-3zm-8 8A1.5 1.5 0 0 1 2.5 9h3A1.5 1.5 0 0 1 7 10.5v3A1.5 1.5 0 0 1 5.5 15h-3A1.5 1.5 0 0 1 1 13.5v-3zm8 0A1.5 1.5 0 0 1 10.5 9h3a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 13.5v-3z"/>
      </svg>
    ),
  '/assets': (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor">
        <path d="M0 2a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2zm1.5 1v2.5h13V3a.5.5 0 0 0-.5-.5H2a.5.5 0 0 0-.5.5zm13 3.5h-13V14a.5.5 0 0 0 .5.5h12a.5.5 0 0 0 .5-.5V6.5zM3 8.5h4v1H3v-1zm0 2.5h6v1H3v-1z"/>
      </svg>
    ),
  '/mes': <span aria-hidden="true">▤</span>,
  '/loans': (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 8h12M10 4l4 4-4 4"/>
      </svg>
    ),
  '/calendar': (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="3" width="12" height="11" rx="1.5" />
        <path d="M5 1.5v3M11 1.5v3M2 6.5h12" />
        <path d="M5 9.5h2M9 9.5h2M5 12h2" />
      </svg>
    ),
  '/business-travelers': (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M1.5 4.5a1.5 1.5 0 0 1 1.5-1.5h10a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H3a1.5 1.5 0 0 1-1.5-1.5v-8z"/>
        <path d="M5.5 3V2a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1M1.5 7.5h13"/>
      </svg>
    ),
  '/directory': (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor">
        <path d="M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm2-3a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm4 8c0-2.2-2.7-4-6-4s-6 1.8-6 4v1h12v-1zm-1.5 0c-.3-1.4-2.2-2.5-4.5-2.5S4.8 11.6 4.5 13h7z"/>
      </svg>
    ),
  '/exchange': (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 11l-3-3 3-3M1 8h14M12 5l3 3-3 3"/>
      </svg>
    ),
};

export default function Sidebar({ onOpenPatchHistory }) {
  const { pathname } = useLocation();
  const { db } = useDb();
  const { user } = useAuth();
  const menuButton = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const currentPath = currentAppRoute(pathname)?.path;
  const count = useMemo(() => {
    const mes = db.assets.filter(isMesEquipment).length;
    return { assets: db.assets.length - mes, mes, travelers: currentTravelerCount(db.loans) };
  }, [db.assets, db.loans]);

  useEffect(() => { setMenuOpen(false); }, [currentPath]);

  function closeMenu() {
    if (!menuOpen) return;
    setMenuOpen(false);
    menuButton.current?.focus();
  }

  return (
    <aside className="sidebar" onKeyDown={(event) => {
      if (event.key === 'Escape') closeMenu();
    }}>
      <div className="brand">
        <div className="brand-mark"><BrandLogo className="brand-logo-svg" /></div>
        <div>
          <strong>STARPLUS ENERGY</strong>
          <span>Asset Management</span>
        </div>
      </div>

      <button type="button" className="workspace-menu-toggle" ref={menuButton}
        aria-controls="workspace-navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
        <svg width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <path d={menuOpen ? 'M4 4l10 10M4 14L14 4' : 'M2 4h14M2 9h14M2 14h14'} />
        </svg>
        Menu
      </button>
      <nav className="nav-list" id="workspace-navigation" aria-label="Main navigation">
        {appRoutes.filter(({ navLabel, adminOnly }) => navLabel && (!adminOnly || user?.role === 'ADMIN')).map(({ path, navLabel, countKey }) => (
          <Link key={path} to={path} className={path === currentPath ? 'nav-item active' : 'nav-item'}
            onClick={closeMenu} aria-current={path === currentPath ? 'page' : undefined}>
            <span className="nav-icon" aria-hidden="true">{NAV_ICONS[path]}</span>
            {navLabel}
            {countKey && <span className="nav-count" title={countKey === 'travelers' ? 'Current business travelers' : undefined}>{count[countKey]}</span>}
          </Link>
        ))}
        <button className="sidebar-footer" type="button" onClick={() => { closeMenu(); onOpenPatchHistory(); }} title="View patch history and release notes">
          <span className="status-dot" aria-hidden="true" />
          <strong>Patch notes <span>v{APP_VERSION}</span></strong>
        </button>
      </nav>
    </aside>
  );
}

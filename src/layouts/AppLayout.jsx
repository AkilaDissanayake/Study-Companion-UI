/**
 * @file AppLayout.jsx
 * @description The main authenticated shell, rendered at /dashboard/*. Owns
 * shell-level UI state (sidebar collapse, mobile drawer, profile menu, the
 * post-login popup) and the shared domain hooks (file manager, settings)
 * that more than one dashboard route needs, so they're fetched once instead
 * of per-route. Route-specific state (active chat session, active quiz)
 * lives in the individual route wrappers under src/pages/dashboard/ instead,
 * driven by URL search params now that real routes exist.
 */

import { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { CheckCircle } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import ConfirmDialog from '../components/ConfirmDialog';
import { useFileManager } from '../hooks/useFileManager';
import { useSettings } from '../hooks/useSettings';
import { useAuth } from '../context/AuthContext';
import * as api from '../services/api';

const ROUTE_TITLES = {
  overview: 'Overview',
  assessments: 'Assessments',
  chat: 'AI Tutor',
  library: 'My Files',
  settings: 'Settings',
};

export default function AppLayout() {
  const { userId } = useAuth();
  const location = useLocation();

  // ── Shell UI state ───────────────────────────────────────────────────
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  // Briefly shows the "Login Successful" overlay when arriving here right
  // after login (see Login.jsx's navigate(..., { state: { showPopup: true } })).
  const [showPopup, setShowPopup] = useState(!!location.state?.showPopup);
  useEffect(() => {
    if (!showPopup) return;
    const timer = setTimeout(() => setShowPopup(false), 2000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Domain hooks (shared across routes, fetched once) ───────────────────
  const fileManager = useFileManager();
  const settings = useSettings();

  // Load initial config (theme + language) once the user is known
  useEffect(() => {
    if (!userId) return;

    const loadConfig = async () => {
      try {
        // getUserConfig() resolves the full {status, message, data} envelope —
        // the actual config fields live under .data, not on the response itself.
        const res = await api.getUserConfig();
        const configData = res.data || {};
        if (configData.theme) {
          settings.setTheme(configData.theme);
          settings.applyTheme(configData.theme);
        }
        if (configData.language) settings.setLanguage(configData.language);
      } catch (err) {
        console.error('Failed to fetch initial config:', err);
      }
    };

    loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Refresh file list and subjects when navigating to the library route, or
  // to assessments (its Flashcards "generate from a file" picker needs the
  // same list).
  useEffect(() => {
    if (!userId) return;
    if (location.pathname.startsWith('/dashboard/library') || location.pathname.startsWith('/dashboard/assessments')) {
      fileManager.fetchSubjects();
      fileManager.fetchUserFiles();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, location.pathname]);

  const routeKey = location.pathname.split('/')[2];
  const title = ROUTE_TITLES[routeKey] ?? 'Overview';
  const isChatRoute = routeKey === 'chat';

  return (
    <div className="flex h-dvh w-screen bg-bg text-text-primary">
      {showPopup && (
        <div className="popup-overlay">
          <div className="popup-card">
            <CheckCircle size={22} />
            Login Successful!
          </div>
        </div>
      )}

      {/* Global delete confirmation dialog (for file manager) */}
      <ConfirmDialog
        isOpen={fileManager.isConfirmOpen}
        onClose={() => fileManager.setIsConfirmOpen(false)}
        onConfirm={fileManager.confirmDelete}
        message={`Are you sure you want to delete "${
          fileManager.fileToDelete?.filename ?? fileManager.subjectToDelete
        }"? This action cannot be undone.`}
      />

      <Sidebar
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <div className="flex flex-1 min-w-0 flex-col">
        <Topbar
          title={title}
          showProfileMenu={showProfileMenu}
          setShowProfileMenu={setShowProfileMenu}
          onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
        />

        {/* .content-area/.chat-active are legacy CSS (index.css) kept
            intentionally — every route below still depends on their padding
            until the tab components get their own Tailwind restyle pass. */}
        <div className={`content-area ${isChatRoute ? 'chat-active' : ''}`}>
          <Outlet context={{ fileManager, settings }} />
        </div>
      </div>
    </div>
  );
}

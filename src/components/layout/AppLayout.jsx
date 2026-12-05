import React, { useState, useRef, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FileCode2,
  GitFork,
  SlidersHorizontal,
  PlayCircle,
  Table2,
  ShieldCheck,
  Download,
  HelpCircle,
  Settings,
  Bell,
  ChevronRight,
  Menu,
  X,
  Database,
  Server,
  Sparkles,
  User,
  FolderKanban,
} from 'lucide-react';
import { useSynthForge } from '../../context/SynthForgeContext';
import { API_BASE_URL } from '../../services/api';
import Modal from '../common/Modal';

const NAV_ITEMS = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard, step: '1' },
  { path: '/schema-studio', label: 'Schema Studio', icon: FileCode2, step: '2' },
  { path: '/relationships', label: 'Relationship Builder', icon: GitFork, step: '3' },
  { path: '/scenario-lab', label: 'Scenario Lab', icon: SlidersHorizontal, step: '4' },
  { path: '/generation', label: 'Generation Studio', icon: PlayCircle, step: '5' },
  { path: '/preview', label: 'Data Preview', icon: Table2, step: '6' },
  { path: '/quality', label: 'Quality Inspector', icon: ShieldCheck, step: '7' },
  { path: '/export', label: 'Export Center', icon: Download, step: '8' },
];

export default function AppLayout({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    projectName,
    setProjectName,
    useDemoMode,
    setUseDemoMode,
    apiBaseUrl,
    setApiBaseUrl,
    activeSchema,
    notifications,
    markAllNotificationsRead,
  } = useSynthForge();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [draftProject, setDraftProject] = useState(projectName);
  const [draftApiUrl, setDraftApiUrl] = useState(apiBaseUrl);

  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const currentNav = NAV_ITEMS.find((n) => n.path === location.pathname) || NAV_ITEMS[0];
  const unreadCount = notifications.filter((n) => !n.read).length;

  const openSettings = () => {
    setDraftProject(projectName);
    setDraftApiUrl(apiBaseUrl);
    setProfileOpen(false);
    setSettingsOpen(true);
  };

  const saveSettings = (e) => {
    e.preventDefault();
    if (draftProject.trim()) setProjectName(draftProject.trim());
    if (draftApiUrl.trim()) setApiBaseUrl(draftApiUrl.trim());
    setSettingsOpen(false);
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
      />

      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-lockup">
            <div className="brand-logo-box" aria-hidden="true">
              <Database size={19} strokeWidth={2.2} />
            </div>
            <div className="brand-text-group">
              <span className="brand-name">SynthForge</span>
              <span className="brand-tagline">Design. Generate. Validate. Test.</span>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-project-box">
          <div className="sidebar-project-label">Current Project</div>
          <div className="sidebar-project-name" title={projectName}>
            {projectName}
          </div>
          <div className="sidebar-project-meta">
            <FolderKanban size={12} />
            <span>
              {activeSchema?.name || 'No schema'} ({activeSchema?.entities?.length || 0} entities)
            </span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Primary navigation">
          <div className="sidebar-section-label">Workspace Workflow</div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
                <span className="sidebar-link-step">{item.step}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button type="button" className="sidebar-footer-btn" onClick={() => setHelpOpen(true)}>
            <HelpCircle size={16} />
            <span>Help & Lifecycle Guide</span>
          </button>
          <button type="button" className="sidebar-footer-btn" onClick={openSettings}>
            <Settings size={16} />
            <span>Workspace Settings</span>
          </button>

          <div className="sidebar-user-card">
            <div className="user-avatar">QA</div>
            <div className="user-info">
              <div className="user-name">CodeITOn Engineer</div>
              <div className="user-role">Synthetic Data Architect</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="main-wrapper">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>

            <div className="breadcrumbs">
              <span
                style={{ cursor: 'pointer' }}
                onClick={() => navigate('/')}
              >
                SynthForge
              </span>
              <ChevronRight size={14} />
              <span className="breadcrumbs-current">{currentNav.label}</span>
            </div>
          </div>

          <div className="topbar-right">
            <span className="topbar-project-pill">
              <FolderKanban size={13} />
              {projectName}
            </span>

            <button
              type="button"
              className={`mode-pill ${useDemoMode ? 'demo' : 'live'}`}
              onClick={() => setUseDemoMode(!useDemoMode)}
              title="Toggle between Demo Mode (client-side synthetic engine) and Live FastAPI Backend"
            >
              {useDemoMode ? <Sparkles size={13} /> : <Server size={13} />}
              {useDemoMode ? 'Demo Mode' : 'Live FastAPI'}
            </button>

            <div className="popover-anchor" ref={notifRef}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
              >
                <Bell size={17} />
                {unreadCount > 0 && <span className="notif-dot" />}
              </button>

              {notifOpen && (
                <div className="popover-menu">
                  <div className="popover-header">
                    <span>Notifications ({unreadCount} unread)</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={markAllNotificationsRead}
                    >
                      Mark read
                    </button>
                  </div>
                  <div className="popover-list">
                    {notifications.map((n) => (
                      <div key={n.id} className="popover-item">
                        <div className="flex-between">
                          <strong style={{ fontSize: '0.81rem' }}>{n.title}</strong>
                          <span className="text-muted" style={{ fontSize: '0.7rem' }}>
                            {n.time}
                          </span>
                        </div>
                        <p className="text-muted" style={{ marginTop: 3, fontSize: '0.77rem' }}>
                          {n.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="popover-anchor" ref={profileRef}>
              <button
                type="button"
                className="topbar-profile-btn"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
              >
                <span className="user-avatar" style={{ width: 26, height: 26, fontSize: '0.7rem' }}>
                  QA
                </span>
                <span>QA Lead</span>
              </button>

              {profileOpen && (
                <div className="popover-menu narrow">
                  <div className="popover-header">
                    <span>CodeITOn 2026</span>
                  </div>
                  <button type="button" className="popover-action-item" onClick={openSettings}>
                    <Settings size={15} />
                    Workspace & API Settings
                  </button>
                  <button
                    type="button"
                    className="popover-action-item"
                    onClick={() => {
                      setProfileOpen(false);
                      setHelpOpen(true);
                    }}
                  >
                    <HelpCircle size={15} />
                    Platform Documentation
                  </button>
                  <button
                    type="button"
                    className="popover-action-item"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/export');
                    }}
                  >
                    <User size={15} />
                    Session Artifacts
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="main-content">{children}</main>
      </div>

      {/* Help Modal */}
      <Modal
        isOpen={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="SynthForge Workflow & Documentation"
        subtitle="Wells Fargo CodeITOn Hackathon 2026 – Fictional Synthetic Data Platform"
        footer={
          <button type="button" className="btn btn-primary" onClick={() => setHelpOpen(false)}>
            Got it
          </button>
        }
      >
        <div className="stack-md">
          <div className="alert alert-info">
            <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Privacy Guarantee:</strong> All data generated or displayed by SynthForge is
              100% fictional. Never upload confidential or real customer production datasets.
            </div>
          </div>
          <div className="stack-sm">
            <h4>8-Step Synthetic Data Lifecycle</h4>
            <ol style={{ margin: 0, paddingLeft: 18, color: 'var(--color-text-secondary)' }}>
              <li><strong>Dashboard:</strong> Launch one of the 4 hackathon demo scenarios or inspect metrics.</li>
              <li><strong>Schema Studio:</strong> Build schemas manually or import JSON Schema / SQL DDL files.</li>
              <li><strong>Relationship Builder:</strong> Connect entities via 1:1, 1:N, or N:M primary/foreign keys.</li>
              <li><strong>Scenario Lab:</strong> Pick generation profiles, distributions, cross-field rules, and 20 anomaly types.</li>
              <li><strong>Generation Studio:</strong> Set record counts, deterministic random seed, and output formats.</li>
              <li><strong>Data Preview:</strong> Explore generated rows, filter invalid/anomalous cells, and compare clean vs defective records.</li>
              <li><strong>Quality Inspector:</strong> Reconcile expected injected defects vs unexpected issues with Recharts analytics.</li>
              <li><strong>Export Center:</strong> Download individual datasets, anomaly ledger, manifest, quality report, or full ZIP bundle.</li>
            </ol>
          </div>
        </div>
      </Modal>

      {/* Settings Modal */}
      <Modal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Workspace & Backend Settings"
        subtitle="Configure project label and FastAPI backend integration"
      >
        <form onSubmit={saveSettings} className="stack-md">
          <div className="form-group">
            <label className="form-label" htmlFor="settings-project-name">
              Project Name
            </label>
            <input
              id="settings-project-name"
              className="form-input"
              value={draftProject}
              onChange={(e) => setDraftProject(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Execution Mode</label>
            <div className="pill-tabs">
              <button
                type="button"
                className={`pill-tab ${useDemoMode ? 'active' : ''}`}
                onClick={() => setUseDemoMode(true)}
              >
                <Sparkles size={14} /> Demo Mode (Local Engine)
              </button>
              <button
                type="button"
                className={`pill-tab ${!useDemoMode ? 'active' : ''}`}
                onClick={() => setUseDemoMode(false)}
              >
                <Server size={14} /> Live FastAPI Backend
              </button>
            </div>
            <span className="form-hint">
              In Demo Mode, schema imports, deterministic generation, validation, and file exports run cleanly in-browser. In Live FastAPI mode, requests target the configured backend API.
            </span>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="settings-api-url">
              Backend API Base URL (VITE_API_BASE_URL)
            </label>
            <input
              id="settings-api-url"
              className="form-input mono"
              value={draftApiUrl}
              onChange={(e) => setDraftApiUrl(e.target.value)}
            />
            <span className="form-hint">Default configured via .env: {API_BASE_URL}</span>
          </div>

          <div className="flex-row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setSettingsOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Settings
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

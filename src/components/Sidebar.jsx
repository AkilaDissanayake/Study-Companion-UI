/**
 * @file Sidebar.jsx
 * @description The main left-hand navigation menu for the dashboard.
 * Active destination is driven by the router (NavLink), not local state.
 * Below 768px it becomes an off-canvas drawer (see `isMobileOpen`/`onCloseMobile`).
 */

import React, { useState, useEffect, useCallback } from 'react';
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  PanelLeftClose,
  PanelLeftOpen,
  LayoutDashboard,
  GraduationCap,
  MessageSquare,
  FolderOpen,
  Settings as SettingsIcon,
  SquarePen,
  MoreVertical,
  Wand2,
  Trash2,
  Search,
  BarChart3,
} from 'lucide-react';
import { getSidebarChats, deleteChatSession, generateChatQuiz, getDueFlashcards } from '../services/api';
import { useNotify } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import ConfirmDialog from './ConfirmDialog';
import IconButton from './ui/IconButton';
import { Input } from './ui/Input';

const NAV_ITEMS = [
  { to: '/dashboard/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/dashboard/assessments', label: 'Assessments', icon: GraduationCap },
  { to: '/dashboard/chat', label: 'AI Tutor', icon: MessageSquare },
  { to: '/dashboard/library', label: 'My Files', icon: FolderOpen },
  { to: '/dashboard/settings', label: 'Settings', icon: SettingsIcon },
];

// Shown only to admins (users.is_admin).
const ADMIN_ITEM = { to: '/dashboard/admin', label: 'Admin', icon: BarChart3 };

const cx = (...classes) => classes.filter(Boolean).join(' ');

// Resets a native <button> to look unstyled, so it can carry arbitrary
// visual styles (chat-row titles, dropdown items) without browser button
// chrome. Tailwind has no utility for `all: unset`, so this stays the one
// deliberate inline-style holdout in an otherwise Tailwind-native file.
const buttonReset = { all: 'unset', cursor: 'pointer', boxSizing: 'border-box' };

export default function Sidebar({ isCollapsed, setIsCollapsed, isMobileOpen, onCloseMobile }) {
  const notify = useNotify();
  const { isAdmin } = useAuth();
  const navItems = isAdmin ? [...NAV_ITEMS, ADMIN_ITEM] : NAV_ITEMS;
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const isChatRoute = location.pathname === '/dashboard/chat';
  const activeSessionId = searchParams.get('session');

  const [chatHistory, setChatHistory] = useState([]);
  const [chatSearchQuery, setChatSearchQuery] = useState('');

  // Due-flashcard count badge — fetched once on mount, same pattern as
  // Topbar's streak chip. Silent on failure: a glanceable nudge, not a
  // critical path. Renders on the merged "Assessments" nav row.
  const [dueFlashcardCount, setDueFlashcardCount] = useState(0);
  useEffect(() => {
    let cancelled = false;
    getDueFlashcards()
      .then((res) => {
        if (!cancelled) setDueFlashcardCount((res.data || []).length);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Delete confirmation
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [chatToDelete, setChatToDelete] = useState(null);

  // Dropdown menu
  const [openMenuId, setOpenMenuId] = useState(null);

  // Close dropdown when user clicks elsewhere, or presses Escape
  useEffect(() => {
    const handleClickOutside = () => setOpenMenuId(null);
    const handleEscape = (e) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('click', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('click', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const fetchChats = useCallback(async () => {
    const run = async () => {
      try {
        const res = await getSidebarChats();
        if (res.data) setChatHistory(res.data);
      } catch (err) {
        notify.error(err.message || 'Could not load your chat history.', { retry: run });
      }
    };
    await run();
  }, [notify]);

  // Fetch chat list whenever the chat route is active or the session changes
  useEffect(() => {
    if (isChatRoute) {
      fetchChats();
    }
  }, [isChatRoute, activeSessionId, fetchChats]);

  // ── Actions ──────────────────────────────────────────────────────────

  const toggleMenu = (e, sessionId) => {
    e.stopPropagation();
    setOpenMenuId(openMenuId === sessionId ? null : sessionId);
  };

  const handleGenerateQuiz = async (e, chat) => {
    e.stopPropagation();
    setOpenMenuId(null);
    try {
      const response = await generateChatQuiz(chat.session_id);
      if (response.status === 'success') {
        navigate(`/dashboard/assessments?view=quizzes&quiz=${response.data.quiz_id}`);
      }
    } catch (error) {
      notify.error(error.message || 'Failed to generate quiz. Please try again.', {
        retry: () => handleGenerateQuiz(e, chat),
      });
    }
  };

  const handleDeleteClick = (e, chat) => {
    e.stopPropagation();
    setOpenMenuId(null);
    setChatToDelete(chat);
    setIsConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!chatToDelete) return;
    try {
      await deleteChatSession(chatToDelete.session_id);
      if (activeSessionId === chatToDelete.session_id) {
        navigate('/dashboard/chat');
      }
      await fetchChats();
    } catch (err) {
      notify.error(err.message || 'Failed to delete chat. Please try again.');
    } finally {
      setIsConfirmOpen(false);
      setChatToDelete(null);
    }
  };

  // Search chats by title (matches the same "New Chat" fallback shown for
  // untitled sessions, so searching that phrase finds them too).
  const filteredChatHistory = chatHistory.filter((chat) => {
    const title = chat.title?.trim() ? chat.title : 'New Chat';
    return title.toLowerCase().includes(chatSearchQuery.trim().toLowerCase());
  });

  return (
    <>
      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={handleConfirmDelete}
        message="Are you sure you want to delete this chat? This action cannot be undone."
      />

      {/* Mobile-only backdrop — hidden above 768px regardless of state via md:hidden. */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 animate-[fadeIn_var(--duration-base)_var(--ease-standard)] bg-black/50 md:hidden"
          onClick={onCloseMobile}
        />
      )}

      <div
        className={cx(
          'fixed inset-y-0 left-0 z-50 flex h-dvh flex-shrink-0 flex-col overflow-hidden bg-sidebar-bg text-sidebar-text transition-[width,transform] duration-300 ease-in-out',
          'md:static md:h-dvh md:translate-x-0',
          isMobileOpen ? 'w-[260px] translate-x-0' : 'w-[260px] -translate-x-full',
          isCollapsed ? 'md:w-[68px]' : 'md:w-[250px]'
        )}
      >
        {/* ── Header ── */}
        <div className="flex min-h-[60px] items-center justify-between border-b border-sidebar-border p-4 box-border">
          {!isCollapsed && <h2 className="m-0 font-[family-name:var(--font-display)] text-sidebar-text">Study Companion</h2>}
          <IconButton
            variant="sidebar"
            size={44}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setIsCollapsed(!isCollapsed)}
            icon={isCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            className="cursor-pointer"
          />
        </div>

        {/* ── Navigation ── */}
        <ul className="m-0 list-none overflow-y-auto py-2">
          {navItems.map(({ to, label, icon: Icon }) => {
            const isActive = location.pathname === to;
            return (
              <React.Fragment key={to}>
                <li
                  className={cx(
                    'mx-2 my-0.5 flex items-center rounded-md transition-colors duration-200',
                    isCollapsed ? 'justify-center' : 'justify-between',
                    isActive ? 'bg-sidebar-surface-hover' : 'hover:bg-sidebar-surface-hover'
                  )}
                >
                  <NavLink
                    to={to}
                    title={isCollapsed ? label : undefined}
                    onClick={onCloseMobile}
                    className={cx(
                      'flex min-w-0 flex-1 cursor-pointer items-center gap-3 whitespace-nowrap rounded-md text-sm font-medium',
                      isCollapsed ? 'justify-center px-0 py-3' : 'justify-start px-4 py-2.5',
                      isActive ? 'text-sidebar-text' : 'text-sidebar-text-muted'
                    )}
                  >
                    <Icon size={18} className="flex-shrink-0" />
                    {!isCollapsed && (
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="overflow-hidden text-ellipsis">{label}</span>
                        {to === '/dashboard/assessments' && dueFlashcardCount > 0 && (
                          <span
                            title={`${dueFlashcardCount} card${dueFlashcardCount === 1 ? '' : 's'} due for review`}
                            className="flex h-[18px] min-w-[18px] flex-shrink-0 items-center justify-center rounded-full bg-primary-500 px-[5px] text-[11px] font-bold text-on-primary [font-variant-numeric:tabular-nums]"
                          >
                            {dueFlashcardCount}
                          </span>
                        )}
                      </span>
                    )}
                  </NavLink>

                  {to === '/dashboard/chat' && isChatRoute && !isCollapsed && (
                    <IconButton
                      variant="sidebar"
                      size={44}
                      title="New Chat"
                      aria-label="Start a new chat"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate('/dashboard/chat');
                      }}
                      icon={<SquarePen size={16} />}
                      className="mr-1 cursor-pointer"
                    />
                  )}
                </li>

                {/* Chat history sub-list — rendered directly under the AI Tutor item */}
                {to === '/dashboard/chat' && isChatRoute && !isCollapsed && chatHistory.length > 0 && (
                  <div className="mx-2 mb-4 ml-5 mt-0">
                    <div className="pl-2">
                      <Input
                        iconLeft={<Search size={14} />}
                        placeholder="Search chats..."
                        aria-label="Search chats by title"
                        value={chatSearchQuery}
                        onChange={(e) => setChatSearchQuery(e.target.value)}
                        style={{
                          padding: '6px 10px 6px 30px',
                          fontSize: 'var(--font-size-body-sm)',
                          background: 'var(--color-sidebar-surface-hover)',
                          borderColor: 'var(--color-sidebar-border)',
                          color: 'var(--color-sidebar-text)',
                        }}
                      />
                    </div>

                    {filteredChatHistory.length === 0 ? (
                      <p className="m-0 py-0 pl-3 pt-2.5 text-sm text-sidebar-text-muted">No matching chats.</p>
                    ) : (
                      <ul className="m-2 mt-2 list-none border-l border-sidebar-border pl-2 text-sm">
                        {filteredChatHistory.map((chat) => {
                          const chatTitle = chat.title?.trim() ? chat.title : 'New Chat';
                          const isActiveChat = activeSessionId === chat.session_id;
                          return (
                            <li
                              key={chat.session_id}
                              className={cx(
                                'my-0.5 grid grid-cols-[1fr_auto] items-center rounded-sm transition-colors duration-200',
                                isActiveChat ? 'bg-sidebar-surface-hover' : 'hover:bg-sidebar-surface-hover'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  navigate(`/dashboard/chat?session=${chat.session_id}`);
                                  if (onCloseMobile) onCloseMobile();
                                }}
                                title={chatTitle}
                                aria-current={isActiveChat ? 'true' : undefined}
                                style={buttonReset}
                                className={cx(
                                  'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap py-2 pl-3 pr-2 text-left font-[family-name:var(--font-body)] text-sidebar-text',
                                  isActiveChat ? 'font-semibold' : 'font-normal'
                                )}
                              >
                                {chatTitle}
                              </button>

                              {/* Three-dot menu — sibling of the select button, never nested inside it */}
                              <div className="relative flex items-center">
                                <IconButton
                                  variant="sidebar"
                                  size={44}
                                  aria-label={`More options for ${chatTitle}`}
                                  aria-haspopup="menu"
                                  aria-expanded={openMenuId === chat.session_id}
                                  onClick={(e) => toggleMenu(e, chat.session_id)}
                                  icon={<MoreVertical size={16} />}
                                  className="cursor-pointer"
                                />

                                {/* Dropdown */}
                                {openMenuId === chat.session_id && (
                                  <div
                                    role="menu"
                                    className="absolute right-0 top-full z-[60] mt-1 min-w-[170px] overflow-hidden rounded-md border border-border bg-surface shadow-md"
                                  >
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={(e) => handleGenerateQuiz(e, chat)}
                                      style={buttonReset}
                                      className="flex w-full items-center px-3 py-2.5 font-[family-name:var(--font-body)] text-sm text-text-primary transition-colors duration-200 hover:bg-surface-hover"
                                    >
                                      <Wand2 size={16} className="mr-2" />
                                      Generate Quiz
                                    </button>

                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={(e) => handleDeleteClick(e, chat)}
                                      style={buttonReset}
                                      className="flex w-full items-center border-t border-border px-3 py-2.5 font-[family-name:var(--font-body)] text-sm text-danger transition-colors duration-200 hover:bg-danger-bg"
                                    >
                                      <Trash2 size={16} className="mr-2" />
                                      Delete
                                    </button>
                                  </div>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </ul>
      </div>
    </>
  );
}

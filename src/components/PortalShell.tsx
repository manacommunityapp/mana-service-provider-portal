import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { cn, UserProfileMenu } from '@manacommunityapp/ui-kit';
import { MaterialIcon } from './PortalUi';

export interface PortalNavItem {
  id: string;
  label: string;
  href: string;
  icon: string;
  badge?: ReactNode;
}

export interface PortalNavGroup {
  id: string;
  title: string;
  items: readonly PortalNavItem[];
}

export interface WorkspaceOption {
  value: string;
  label: string;
}

export interface PortalShellProps {
  portalName: string;
  pageTitle: string;
  pageSubtitle?: string;
  navGroups: readonly PortalNavGroup[];
  activeItemId: string;
  onNavigate: (item: PortalNavItem) => void;
  workspaceOptions: readonly WorkspaceOption[];
  selectedWorkspace: string;
  onWorkspaceChange: (value: string) => void;
  selectedWorkspaceLabel: string;
  userName: string;
  userEmail?: string | null;
  userRoleLabel?: string | null;
  onLogout: () => void;
  busy?: boolean;
  children: ReactNode;
}

export function PortalShell({
  portalName,
  pageTitle,
  pageSubtitle,
  navGroups,
  activeItemId,
  onNavigate,
  workspaceOptions,
  selectedWorkspace,
  onWorkspaceChange,
  selectedWorkspaceLabel,
  userName,
  userEmail,
  userRoleLabel,
  onLogout,
  busy = false,
  children,
}: PortalShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [filterText, setFilterText] = useState('');

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const query = filterText.trim().toLowerCase();
  const visibleGroups = useMemo(() => {
    if (!query) return navGroups;
    return navGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => item.label.toLowerCase().includes(query)),
      }))
      .filter((group) => group.items.length > 0);
  }, [navGroups, query]);

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const compact = !isMobileDrawer && collapsed;
    return (
      <>
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            className={cn(
              'flex h-16 items-center border-b border-white/10',
              compact ? 'justify-center px-2' : 'justify-between px-4',
            )}
          >
            {!compact ? (
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#004AC6] font-heading text-sm font-bold text-white">
                  M
                </div>
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-heading text-sm font-semibold leading-tight text-white">Mana</span>
                  <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#B4C5FF]">
                    Provider Portal
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#004AC6] font-heading text-sm font-bold text-white">
                M
              </div>
            )}

            {isMobileDrawer ? (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation drawer"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#B4C5FF] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004AC6]"
              >
                <MaterialIcon name="close" className="text-[20px]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCollapsed((current) => !current)}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-lg text-[#B4C5FF] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004AC6]',
                  compact && 'mt-2',
                )}
              >
                <MaterialIcon name={collapsed ? 'dock_to_right' : 'dock_to_left'} className="text-[18px]" />
              </button>
            )}
          </div>

          {!compact ? (
            <div className="px-3 pt-3">
              <div className="relative">
                <MaterialIcon
                  name="search"
                  className="pointer-events-none absolute left-2.5 top-2 text-[18px] text-[#B4C5FF]"
                />
                <input
                  type="search"
                  value={filterText}
                  onChange={(event) => setFilterText(event.target.value)}
                  placeholder="Find section..."
                  aria-label="Filter navigation"
                  className="h-8 w-full rounded-lg border border-white/10 bg-white/10 pl-8 pr-2.5 text-xs text-[#EEF0FF] placeholder:text-[#B4C5FF]/70 focus:outline-none focus:ring-2 focus:ring-[#004AC6]"
                />
              </div>
            </div>
          ) : null}

          <nav
            aria-label={`${portalName} navigation`}
            className={cn('hide-scrollbar flex flex-1 flex-col gap-3 overflow-y-auto pt-3 pb-4', compact ? 'px-2' : 'px-2.5')}
          >
            {visibleGroups.length === 0 ? (
              <div className="px-2 py-6 text-center text-xs text-[#B4C5FF]">
                <p>No sections match &ldquo;{filterText}&rdquo;</p>
                <button
                  type="button"
                  onClick={() => setFilterText('')}
                  className="mt-2 font-semibold text-[#E6FAF5] underline"
                >
                  Clear filter
                </button>
              </div>
            ) : (
              visibleGroups.map((group, groupIndex) => (
                <div
                  key={group.id}
                  className={cn('flex flex-col gap-1', groupIndex > 0 && 'border-t border-white/10 pt-3')}
                >
                  {!compact ? (
                    <span className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#B4C5FF]">
                      {group.title}
                    </span>
                  ) : null}
                  {group.items.map((item) => {
                    const active = item.id === activeItemId;
                    return (
                      <a
                        key={item.id}
                        href={item.href}
                        title={compact ? item.label : undefined}
                        aria-label={compact ? item.label : undefined}
                        aria-current={active ? 'page' : undefined}
                        onClick={(event) => {
                          if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
                            return;
                          }
                          event.preventDefault();
                          onNavigate(item);
                          setMobileOpen(false);
                        }}
                        className={cn(
                          'flex items-center rounded-lg text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004AC6]',
                          compact ? 'h-10 justify-center px-0' : 'min-h-8 gap-3 px-2.5 py-1.5',
                          isMobileDrawer && 'min-h-10 px-3',
                          active
                            ? 'bg-[#E6FAF5] text-[#00513B] shadow-xs'
                            : 'text-[#EEF0FF]/85 hover:bg-white/10 hover:text-white',
                        )}
                      >
                        <MaterialIcon
                          name={item.icon}
                          filled={active}
                          className={cn('shrink-0 text-[20px]', active ? 'text-[#006247]' : 'text-[#B4C5FF]')}
                        />
                        {!compact ? <span className="min-w-0 flex-1 truncate">{item.label}</span> : null}
                        {!compact && item.badge ? <span className="shrink-0">{item.badge}</span> : null}
                      </a>
                    );
                  })}
                </div>
              ))
            )}
          </nav>
        </div>

        {!compact ? (
          <div className="border-t border-white/10 p-3">
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white/10 p-2.5">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#B4C5FF]">
                  Signed in as
                </span>
                <span className="truncate text-xs font-medium text-white">{userName}</span>
                {userEmail ? <span className="truncate text-[11px] text-[#EEF0FF]/85">{userEmail}</span> : null}
              </div>
              {isMobileDrawer ? (
                <button
                  type="button"
                  onClick={onLogout}
                  disabled={busy}
                  aria-label="Sign out"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 disabled:opacity-50"
                >
                  <MaterialIcon name="logout" className="text-[18px]" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </>
    );
  };

  return (
    <div className="flex min-h-screen bg-[#F0F4FF] text-[#131B2E]">
      {/* Desktop persistent indigo-violet sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 flex-col justify-between border-r border-white/10 bg-gradient-to-b from-[#1E1B4B] via-[#312E81] to-[#4C1D95] text-[#EEF0FF] transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen',
          collapsed ? 'w-[76px]' : 'w-[220px]',
        )}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile slide-out drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Portal navigation">
          <div
            className="fixed inset-0 bg-[#131B2E]/50 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 flex min-h-screen w-[240px] max-w-[85vw] flex-col justify-between bg-gradient-to-b from-[#1E1B4B] via-[#312E81] to-[#4C1D95] text-[#EEF0FF] shadow-xl">
            {renderSidebarBody(true)}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-[#C3C6D7] bg-[#FFFFFF] px-3 py-2 lg:px-6 lg:py-0">
          <div className="flex h-12 items-center justify-between gap-3 lg:h-14">
            <div className="flex min-w-0 items-center gap-2.5 lg:gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#C3C6D7] bg-[#FFFFFF] text-[#131B2E] hover:bg-[#F2F3FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004AC6] lg:hidden"
              >
                <MaterialIcon name="menu" className="text-[20px]" />
              </button>
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#004AC6] font-heading text-xs font-bold text-white lg:hidden">
                M
              </div>
              <div className="flex min-w-0 flex-col">
                <h1 className="truncate font-heading text-base font-bold leading-tight text-[#131B2E]">
                  {pageTitle}
                </h1>
                {pageSubtitle ? (
                  <span className="hidden truncate text-xs text-[#434655] sm:block">{pageSubtitle}</span>
                ) : null}
              </div>
            </div>

            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <label className="hidden min-w-0 items-center gap-2 lg:flex">
                <span className="sr-only">Active community workspace</span>
                <MaterialIcon name="apartment" className="shrink-0 text-[18px] text-[#004AC6]" />
                <select
                  aria-label="Workspace selector"
                  value={selectedWorkspace}
                  onChange={(event) => onWorkspaceChange(event.target.value)}
                  className="h-9 max-w-60 rounded-lg border border-[#C3C6D7] bg-[#F2F3FF] pl-3 pr-8 text-xs font-medium text-[#131B2E] focus:border-[#004AC6] focus:outline-none focus:ring-2 focus:ring-[#004AC6]/20"
                >
                  <option value="">Select workspace</option>
                  {workspaceOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-center gap-2 border-[#C3C6D7] lg:border-l lg:pl-3">
                <UserProfileMenu
                  name={userName}
                  email={userEmail}
                  roleLabel={userRoleLabel || 'Service Provider'}
                  contextLabel={selectedWorkspaceLabel}
                  onLogout={onLogout}
                  busy={busy}
                />
              </div>
            </div>
          </div>

          {/* Mobile prominent workspace selector */}
          <label className="mt-2 flex w-full items-center gap-2 lg:hidden">
            <span className="sr-only">Active community workspace</span>
            <MaterialIcon name="apartment" className="shrink-0 text-[18px] text-[#004AC6]" />
            <select
              aria-label="Workspace selector"
              value={selectedWorkspace}
              onChange={(event) => onWorkspaceChange(event.target.value)}
              className="h-10 w-full rounded-lg border border-[#C3C6D7] bg-[#F2F3FF] px-3 text-xs font-medium text-[#131B2E] focus:border-[#004AC6] focus:outline-none focus:ring-2 focus:ring-[#004AC6]/20"
            >
              <option value="">Select workspace</option>
              {workspaceOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </header>

        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-3 pt-3 pb-20 sm:px-4 lg:pb-6 safe-area-bottom">
          {children}
        </main>
      </div>
    </div>
  );
}

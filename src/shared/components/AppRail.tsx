import React from 'react';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  FileText,
  Lock,
  Moon,
  Network,
  Settings,
  Sun,
} from 'lucide-react';
import type { WorkspaceSection } from '../../app/hooks/useGlobalShortcuts';
import type { ThemeMode } from '../../app/hooks/useTheme';

interface AppRailProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  counts: Record<WorkspaceSection, number>;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenInspector?: () => void;
  onOpenSettings: () => void;
  onLockVault: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceSection;
  label: string;
  shortLabel: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'journal',
    label: 'Morning Pages',
    shortLabel: 'Journal',
    shortcut: 'Alt+1',
    icon: BookOpen,
  },
  {
    id: 'notes',
    label: 'Notes',
    shortLabel: 'Notes',
    shortcut: 'Alt+2',
    icon: FileText,
  },
  {
    id: 'tasks',
    label: 'Tasks',
    shortLabel: 'Tasks',
    shortcut: 'Alt+3',
    icon: CheckSquare,
  },
  {
    id: 'calendar',
    label: 'Calendar',
    shortLabel: 'Calendar',
    shortcut: 'Alt+4',
    icon: Calendar,
  },
  {
    id: 'graph',
    label: 'Knowledge Graph',
    shortLabel: 'Graph',
    shortcut: 'Alt+5',
    icon: Network,
  },
];

export function AppRail({
  activeSection,
  onSelectSection,
  counts,
  theme,
  onToggleTheme,
  onOpenSettings,
  onLockVault,
}: AppRailProps): React.ReactElement {
  return (
    <aside
      aria-label="Primary Workspace Navigation"
      className="flex h-full w-[92px] shrink-0 flex-col items-center justify-between border-r border-outline-variant/40 bg-surface-container-low py-3 select-none"
    >
      {/* Top 5 M3 Navigation Rail Destinations */}
      <nav className="flex w-full flex-col items-center gap-2.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          const badgeCount = counts[item.id];

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              title={`${item.label} (${item.shortcut})`}
              className="group flex w-full flex-col items-center gap-1 px-1.5 focus:outline-none"
            >
              <div
                className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-150 ${
                  active
                    ? 'bg-secondary-container text-on-secondary-container shadow-xs'
                    : 'text-on-surface-variant group-hover:bg-surface-container-highest/70 group-hover:text-on-surface'
                }`}
              >
                <Icon className="h-[19px] w-[19px]" />
                {badgeCount > 0 && (
                  <span
                    className={`absolute -top-1 -right-0.5 min-w-[18px] rounded-full px-1 text-center text-[10px] leading-[16px] font-semibold ${
                      active
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container-highest text-on-surface-variant'
                    }`}
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </div>
              <span
                className={`text-sm leading-tight tracking-tight transition-colors ${
                  active
                    ? 'font-semibold text-on-surface'
                    : 'font-medium text-on-surface-variant group-hover:text-on-surface'
                }`}
              >
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Utility Actions */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onOpenSettings}
          title="Settings & Preferences"
          aria-label="Open settings"
          className="flex h-10 w-10 items-center justify-center rounded-2xl text-on-surface-variant transition-colors hover:bg-surface-container-highest/70 hover:text-primary"
        >
          <Settings className="h-[19px] w-[19px]" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={
            theme === 'dark'
              ? 'Switch to Light Mode (Ctrl+Shift+D)'
              : 'Switch to Dark Mode (Ctrl+Shift+D)'
          }
          className="flex h-10 w-10 items-center justify-center rounded-2xl text-on-surface-variant transition-colors hover:bg-surface-container-highest/70 hover:text-on-surface"
        >
          {theme === 'dark' ? (
            <Sun className="h-[19px] w-[19px]" />
          ) : (
            <Moon className="h-[19px] w-[19px]" />
          )}
        </button>

        <button
          type="button"
          onClick={onLockVault}
          title="Lock Vault (Ctrl+Shift+L)"
          className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary-container/60 text-on-primary-container transition-colors hover:bg-primary-container"
        >
          <Lock className="h-[18px] w-[18px]" />
        </button>
      </div>
    </aside>
  );
}

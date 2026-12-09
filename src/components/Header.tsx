import { useMemo, useState, type KeyboardEvent, type MutableRefObject } from 'react';
import { planReadiness } from '../engine/index.js';
import { BRAND } from '../lib/branding.js';
import { useTheme } from '../lib/theme.js';
import type { Plan } from '../schemas/index.js';
import { tryShareHash } from '../state/share.js';
import { BrandMark, Icon, type IconName } from './Icon.js';
import { Confirm } from './ui.js';

export type TabId =
  'setup' | 'schedule' | 'budget' | 'checklist' | 'vendors' | 'assistant' | 'agents';

export interface HeaderProps {
  plan: Plan | null;
  tab: TabId;
  hasTabPanel: boolean;
  onTabChange: (tab: TabId) => void;
  onReset: () => void;
  tabs: readonly { id: TabId; label: string; icon: IconName }[];
  refs: MutableRefObject<Record<string, HTMLButtonElement | null>>;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

export function Header({
  plan,
  tab,
  hasTabPanel,
  onTabChange,
  onReset,
  tabs,
  refs,
  onKeyDown,
}: HeaderProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [share, setShare] = useState<{
    status: 'copied' | 'manual' | 'too_large';
    url: string;
  } | null>(null);
  const readiness = useMemo(() => (plan ? planReadiness(plan) : null), [plan]);
  const { theme, toggle } = useTheme();

  async function copyLink(current: Plan) {
    const built = tryShareHash(current);
    if (!built.ok) {
      setShare({ status: 'too_large', url: '' });
      return;
    }
    const url = `${window.location.origin}${window.location.pathname}${built.hash}`;
    try {
      await navigator.clipboard.writeText(url);
      setShare({ status: 'copied', url });
    } catch {
      setShare({ status: 'manual', url });
    }
  }

  return (
    <header
      role="banner"
      className="no-print z-30 w-full overflow-y-auto border-b border-line bg-card/90 p-4 shadow-sm backdrop-blur-md transition-colors duration-200 sm:p-5 md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:justify-between md:border-b-0 md:border-r lg:w-72"
    >
      <div>
        <div className="flex items-center justify-between gap-3 border-b border-line/60 pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark className="h-9 w-9 shrink-0 shadow-sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate font-display text-lg font-bold tracking-tight text-ink">
                  {BRAND.name}
                </h1>
              </div>
              <p className="truncate text-[11px] font-medium text-ink-soft">{BRAND.tagline}</p>
            </div>
          </div>
          <button
            type="button"
            className="btn-secondary flex min-h-10 min-w-10 shrink-0 items-center justify-center px-2.5 text-xs font-semibold"
            onClick={toggle}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Plan navigation" className="mt-4">
          <p className="mb-2 hidden px-1 text-[10px] font-bold uppercase tracking-wider text-ink-soft md:block">
            Workspace
          </p>
          <div
            role="tablist"
            aria-label="Plan sections"
            className="flex gap-1.5 overflow-x-auto rounded-2xl bg-paper/60 p-1 md:flex-col md:overflow-x-visible md:rounded-none md:bg-transparent md:p-0"
          >
            {tabs.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  ref={(el) => {
                    refs.current[t.id] = el;
                  }}
                  id={`tab-${t.id}`}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  aria-controls={hasTabPanel && active ? `panel-${t.id}` : undefined}
                  tabIndex={active ? 0 : -1}
                  className={`flex min-h-11 shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all duration-150 sm:text-sm md:shrink ${
                    active
                      ? 'bg-accent text-on-accent shadow-sm'
                      : 'text-ink-soft hover:bg-paper hover:text-ink'
                  }`}
                  onClick={() => onTabChange(t.id)}
                  onKeyDown={onKeyDown}
                >
                  <Icon name={t.icon} className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t.label}</span>
                  {active && (
                    <span className="ml-auto hidden h-1.5 w-1.5 rounded-full bg-on-accent md:inline-block" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {readiness && (
          <div
            className="mt-4 rounded-2xl border border-line/60 bg-paper/60 p-3.5 md:mt-6"
            aria-label="Plan readiness"
          >
            <div className="flex items-baseline justify-between text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-ink">
                <span className="inline-block h-2 w-2 rounded-full bg-accent" />
                Readiness {readiness.percent}%
              </span>
              <span className="text-[11px] font-normal text-ink-soft">
                {readiness.tasksDone}/{readiness.tasksTotal} tasks
              </span>
            </div>
            <progress
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full accent-accent"
              max={100}
              value={readiness.percent}
              aria-label="Plan readiness percent"
            />
            <p className="mt-1 text-right text-[11px] text-ink-soft">
              {readiness.quotesVerified}/{readiness.quotesTotal} vendors
            </p>
          </div>
        )}
      </div>

      <div className="mt-4 space-y-2 border-t border-line/60 pt-3 md:mt-auto">
        {plan && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              className="btn-secondary flex min-h-9 flex-1 items-center justify-center gap-1.5 px-2.5 text-xs font-semibold"
              onClick={() => void copyLink(plan)}
              aria-label="Share link"
            >
              <Icon name="link" className="h-3.5 w-3.5" />
              <span>Share link</span>
            </button>
            <button
              type="button"
              className="btn-secondary flex min-h-9 flex-1 items-center justify-center gap-1.5 px-2.5 text-xs font-semibold"
              onClick={() => window.print()}
              aria-label="Print summary"
            >
              <Icon name="printer" className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              className="btn-secondary flex min-h-9 items-center justify-center gap-1.5 px-2.5 text-xs font-semibold text-warn hover:border-warn"
              onClick={() => setConfirmReset(true)}
              aria-label="Reset"
            >
              <Icon name="reset" className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        )}

        <div aria-live="polite" className="space-y-2">
          {share?.status === 'copied' && (
            <div className="flex items-center gap-2 rounded-xl border border-ok/30 bg-ok-soft px-3 py-2 text-xs font-medium text-ok shadow-sm">
              <Icon name="check" className="h-4 w-4 shrink-0 text-ok" />
              <span>Link copied. Anyone with this link can view this plan.</span>
            </div>
          )}
          {share?.status === 'too_large' && (
            <p className="rounded-xl border border-warn/30 bg-warn-soft px-3 py-2 text-xs font-medium text-warn">
              This plan is too large to encode in a URL. Use Print or CSV/ICS export instead.
            </p>
          )}
          {share?.status === 'manual' && (
            <div className="rounded-xl border border-line bg-paper p-2.5 text-xs">
              <label htmlFor="share-url" className="label text-xs">
                Copy this link
              </label>
              <input
                id="share-url"
                readOnly
                className="input font-mono text-xs"
                value={share.url}
                onFocus={(e) => e.currentTarget.select()}
              />
            </div>
          )}
          {confirmReset && (
            <div className="mt-2">
              <Confirm
                prompt="Reset the whole plan? Your schedule, budget, checklist and quotes will be cleared from this browser."
                confirmLabel="Yes, reset"
                onCancel={() => setConfirmReset(false)}
                onConfirm={() => {
                  setConfirmReset(false);
                  setShare(null);
                  onReset();
                }}
              />
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

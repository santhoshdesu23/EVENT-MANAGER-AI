import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useOrchestration } from './agents/useOrchestration.js';
import { AgentExecutionView } from './components/AgentExecutionView.js';
import { DashboardTabs } from './components/DashboardTabs.js';
import { Header, type TabId } from './components/Header.js';
import type { IconName } from './components/Icon.js';
import { LandingView } from './components/LandingView.js';
import { NoticeBanner } from './components/NoticeBanner.js';
import { PlanMasthead } from './components/PlanMasthead.js';
import { PrintSummary } from './components/PrintSummary.js';
import { ProgressPanel } from './components/ProgressPanel.js';
import { Toast } from './components/Toast.js';
import { buildPlanFromOrchestration } from './engine/index.js';
import { todayISO } from './lib/today.js';
import type { OrchestratePlanRequest, OrchestratedPlanResponse } from './schemas/index.js';
import { loadInitial, safeStorage, usePlanStore, type InitialLoad } from './state/planStore.js';

const TABS = [
  { id: 'schedule', label: 'Schedule', icon: 'calendar' },
  { id: 'budget', label: 'Budget', icon: 'wallet' },
  { id: 'checklist', label: 'Checklist', icon: 'route' },
  { id: 'vendors', label: 'Vendors', icon: 'store' },
  { id: 'assistant', label: 'AI Assistant', icon: 'sparkle' },
  { id: 'agents', label: 'Agent Review', icon: 'file' },
  { id: 'setup', label: 'Event setup', icon: 'pencil' },
] as const satisfies readonly { id: TabId; label: string; icon: IconName }[];

export default function App({
  initial,
  today: todayProp,
  startOnSetup = false,
}: {
  initial?: InitialLoad;
  today?: string;
  startOnSetup?: boolean;
}) {
  const [boot] = useState<InitialLoad>(
    () => initial ?? loadInitial(window.location.hash, safeStorage()),
  );
  const [today] = useState(() => todayProp ?? todayISO());
  const { state, dispatch } = usePlanStore(boot);
  const orchestration = useOrchestration();
  const [showLanding, setShowLanding] = useState(!boot.plan && !startOnSetup);
  const [tab, setTab] = useState<TabId>(boot.plan ? 'schedule' : 'setup');
  const [notice, setNotice] = useState(boot.notice);
  const [progressOpen, setProgressOpen] = useState(false);
  const [lastRequest, setLastRequest] = useState<OrchestratePlanRequest | null>(null);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const dismissToast = useCallback(() => dispatch({ type: 'dismissToast' }), [dispatch]);
  const plan = state.plan;

  const focusTitleNext = useRef(false);
  useEffect(() => {
    if (!focusTitleNext.current || !plan) return;
    focusTitleNext.current = false;
    document.getElementById('plan-title')?.focus();
  }, [plan]);

  function openBuiltPlan(request: OrchestratePlanRequest, res: OrchestratedPlanResponse) {
    focusTitleNext.current = true;
    dispatch({ type: 'create', plan: buildPlanFromOrchestration(request, res) });
    setShowLanding(false);
    setTab('schedule');
  }

  async function launchAgents(request: OrchestratePlanRequest) {
    setLastRequest(request);
    setShowLanding(false);
    const res = await orchestration.run(request);
    if (res?.review.passedCritical) {
      openBuiltPlan(request, res);
      orchestration.cancel();
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const index = TABS.findIndex((t) => t.id === tab);
    let next = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (index - 1 + TABS.length) % TABS.length;
    } else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = TABS.length - 1;
    else return;
    event.preventDefault();
    const target = TABS[next];
    if (target) {
      setTab(target.id);
      refs.current[target.id]?.focus();
    }
  }

  const runningAgents = orchestration.state.status !== 'idle';

  return (
    <div className="min-h-screen bg-paper text-ink md:flex">
      <a
        href="#main"
        className="sr-only-focusable no-print fixed left-3 top-3 z-50 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent shadow-elevated"
      >
        Skip to main content
      </a>
      <Header
        plan={plan}
        tab={tab}
        hasTabPanel={!runningAgents && (!showLanding || Boolean(plan))}
        onTabChange={(next) => {
          setShowLanding(false);
          if (runningAgents) orchestration.cancel();
          setTab(next);
        }}
        onReset={() => {
          orchestration.cancel();
          dispatch({ type: 'reset' });
          setNotice(null);
          setShowLanding(true);
          setTab('setup');
          if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
        }}
        tabs={TABS}
        refs={refs}
        onKeyDown={onKeyDown}
      />

      <div className="min-w-0 flex-1">
        <main id="main" className="no-print mx-auto max-w-5xl px-4 pb-28 pt-6 sm:px-6 sm:pt-8">
          {notice && (
            <NoticeBanner
              notice={notice}
              sharedPreview={state.sharedPreview}
              storedPlan={boot.storedPlan}
              onSaveShared={() => {
                dispatch({ type: 'commitShared' });
                setNotice(null);
              }}
              onRestoreSaved={(saved) => {
                dispatch({ type: 'replace', plan: saved });
                setNotice(null);
                if (window.location.hash) {
                  window.history.replaceState(null, '', window.location.pathname);
                }
              }}
              onDismiss={() => setNotice(null)}
            />
          )}

          {runningAgents ? (
            <AgentExecutionView
              state={orchestration.state}
              onCancel={() => {
                orchestration.cancel();
                setTab('setup');
              }}
              onRetry={() => {
                if (lastRequest) void launchAgents(lastRequest);
              }}
              onBackToSetup={() => {
                orchestration.cancel();
                setTab('setup');
              }}
              onOpenDashboard={() => {
                if (lastRequest && orchestration.state.result) {
                  openBuiltPlan(lastRequest, orchestration.state.result);
                  orchestration.cancel();
                }
              }}
            />
          ) : showLanding && !plan ? (
            <LandingView
              hasSavedPlan={Boolean(boot.storedPlan)}
              onStart={() => setShowLanding(false)}
              onResume={() => {
                if (boot.storedPlan) {
                  dispatch({ type: 'replace', plan: boot.storedPlan });
                  setShowLanding(false);
                  setTab('schedule');
                }
              }}
            />
          ) : (
            <>
              {plan && (
                <PlanMasthead plan={plan} today={today} onOpenReview={() => setTab('agents')} />
              )}
              <DashboardTabs
                tab={tab}
                plan={plan}
                initialRequest={lastRequest}
                today={today}
                dispatch={dispatch}
                onTabChange={setTab}
                onRunAgents={(req) => void launchAgents(req)}
              />
            </>
          )}
        </main>
      </div>

      {plan && !runningAgents && (
        <ProgressPanel
          plan={plan}
          open={progressOpen}
          onToggle={() => setProgressOpen((v) => !v)}
          onNavigate={(next) => {
            setTab(next);
            setProgressOpen(false);
          }}
        />
      )}
      {plan && <PrintSummary plan={plan} today={today} />}
      <Toast toast={state.toast} occasion={plan?.occasion ?? 'wedding'} onDismiss={dismissToast} />
    </div>
  );
}

import { lazy, Suspense } from 'react';
import type { Plan } from '../schemas/index.js';
import type { Action } from '../state/planStore.js';
import type { OrchestratePlanRequest } from '../schemas/index.js';
import { AgentReviewTab } from './AgentReviewTab.js';
import { AssistantTab } from './AssistantTab.js';
import { BudgetTab } from './BudgetTab.js';
import { ChecklistTab } from './ChecklistTab.js';
import type { TabId } from './Header.js';
import { PlanSetup } from './PlanSetup.js';
import { ScheduleTab } from './ScheduleTab.js';
import { EmptyState } from './ui.js';

const VendorsTab = lazy(() => import('./VendorsTab.js'));

export function DashboardTabs({
  tab,
  plan,
  initialRequest,
  today,
  dispatch,
  onTabChange,
  onRunAgents,
}: {
  tab: TabId;
  plan: Plan | null;
  initialRequest?: OrchestratePlanRequest | null;
  today: string;
  dispatch: (action: Action) => void;
  onTabChange: (tab: TabId) => void;
  onRunAgents: (req: OrchestratePlanRequest) => void;
}) {
  const needPlan = (
    <EmptyState
      title="Set up your event and run the 3 AI agents."
      action="Go to Event setup"
      onAction={() => onTabChange('setup')}
    />
  );

  return (
    <div
      role="tabpanel"
      id={`panel-${tab}`}
      aria-labelledby={`tab-${tab}`}
      tabIndex={0}
      className="panel-enter outline-none"
      key={tab}
    >
      {tab === 'setup' && (
        <PlanSetup
          key={plan ? 'existing' : initialRequest ? 'draft' : 'new'}
          today={today}
          existing={plan}
          initialRequest={initialRequest}
          onRunAgents={onRunAgents}
        />
      )}
      {tab === 'schedule' &&
        (plan ? (
          <ScheduleTab
            plan={plan}
            today={today}
            onReplacePlan={(next) => dispatch({ type: 'replace', plan: next })}
          />
        ) : (
          needPlan
        ))}
      {tab === 'budget' &&
        (plan ? <BudgetTab plan={plan} today={today} dispatch={dispatch} /> : needPlan)}
      {tab === 'checklist' &&
        (plan ? <ChecklistTab plan={plan} today={today} dispatch={dispatch} /> : needPlan)}
      {tab === 'vendors' &&
        (plan ? (
          <Suspense fallback={<p role="status">Loading vendors…</p>}>
            <VendorsTab plan={plan} dispatch={dispatch} />
          </Suspense>
        ) : (
          needPlan
        ))}
      {tab === 'assistant' &&
        (plan ? <AssistantTab plan={plan} today={today} onNavigate={onTabChange} /> : needPlan)}
      {tab === 'agents' && (plan ? <AgentReviewTab plan={plan} /> : needPlan)}
    </div>
  );
}

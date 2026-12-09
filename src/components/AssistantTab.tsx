import { lazy, Suspense } from 'react';
import type { InsightTab } from '../engine/index.js';
import type { Plan } from '../schemas/index.js';
import { AssistantPanel } from './AssistantPanel.js';

const IdeasPanel = lazy(() => import('./IdeasPanel.js'));

export function AssistantTab({
  plan,
  today,
  onNavigate,
}: {
  plan: Plan;
  today: string;
  onNavigate: (tab: InsightTab) => void;
}) {
  return (
    <div className="space-y-6">
      <AssistantPanel plan={plan} today={today} onNavigate={onNavigate} />
      <Suspense fallback={<p role="status">Loading ideas…</p>}>
        <IdeasPanel plan={plan} />
      </Suspense>
    </div>
  );
}

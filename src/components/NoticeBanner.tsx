import type { Plan } from '../schemas/index.js';
import { Icon } from './Icon.js';

export function NoticeBanner({
  notice,
  sharedPreview,
  storedPlan,
  onSaveShared,
  onRestoreSaved,
  onDismiss,
}: {
  notice: { kind: 'shared' | 'bad_link'; message: string };
  sharedPreview: boolean;
  storedPlan: Plan | null | undefined;
  onSaveShared: () => void;
  onRestoreSaved: (plan: Plan) => void;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className={`mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm shadow-sm ${
        notice.kind === 'bad_link'
          ? 'border-warn/40 bg-warn-soft text-warn'
          : 'border-line bg-accent-soft text-ink'
      }`}
    >
      <p className="flex items-center gap-2 font-medium">
        {notice.kind === 'bad_link' && <Icon name="alert" className="h-4 w-4 shrink-0 text-warn" />}
        <span>{notice.message}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {sharedPreview && (
          <button
            type="button"
            className="btn-primary min-h-8 px-3 text-xs font-semibold"
            onClick={onSaveShared}
          >
            Save to browser
          </button>
        )}
        {sharedPreview && storedPlan && (
          <button
            type="button"
            className="btn-secondary min-h-8 px-3 text-xs font-semibold"
            onClick={() => onRestoreSaved(storedPlan)}
          >
            Restore saved plan
          </button>
        )}
        <button
          type="button"
          className="btn-quiet min-h-8 shrink-0 text-xs font-semibold"
          onClick={onDismiss}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

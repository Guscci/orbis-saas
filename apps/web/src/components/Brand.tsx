import { APP_DESCRIPTION, APP_NAME } from "@orbis/shared";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-blue-400/40 bg-blue-600 shadow-sm">
        <span className="text-[11px] font-semibold tracking-[0.22em] text-white">OR</span>
      </div>
      {!compact && (
        <div>
          <p className="text-sm font-semibold tracking-[0.28em] text-white">{APP_NAME}</p>
          <p className="text-[9px] uppercase tracking-[0.2em] text-slate-400">{APP_DESCRIPTION}</p>
        </div>
      )}
    </div>
  );
}

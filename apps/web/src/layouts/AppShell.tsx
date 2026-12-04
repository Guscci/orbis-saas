import { NavLink, Outlet } from "react-router-dom";
import { Brand } from "../components/Brand";
import { Icon, type IconName } from "../components/Icon";
import { getInitials } from "../lib/format";
import { useAuth } from "../auth/context";

const workspaceModules: Array<{
  to: string;
  label: string;
  icon: IconName;
  permission: string;
  end?: boolean;
}> = [
  { to: "/", label: "Resumen", icon: "dashboard", permission: "organization.read", end: true },
  { to: "/customers", label: "Clientes", icon: "users", permission: "customers.read" },
];

const upcomingModules: Array<{ label: string; icon: IconName }> = [
  { label: "Inventario", icon: "box" },
  { label: "Ventas", icon: "receipt" },
  { label: "Finanzas", icon: "wallet" },
  { label: "Reportes", icon: "chart" },
  { label: "Auditoría", icon: "shield" },
];

function SidebarLink({
  to,
  label,
  icon,
  end,
}: {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
          isActive
            ? "bg-white/10 text-white"
            : "text-slate-400 hover:bg-white/5 hover:text-white"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            name={icon}
            className={`size-[18px] ${isActive ? "text-blue-300" : "text-slate-500"}`}
          />
          {label}
          {isActive && <span className="ml-auto size-1.5 rounded-full bg-blue-400" />}
        </>
      )}
    </NavLink>
  );
}

export function AppShell() {
  const { session, logout } = useAuth();

  if (!session) {
    return null;
  }

  const visibleWorkspaceModules = workspaceModules.filter((module) =>
    session.permissions.includes(module.permission),
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto flex min-h-screen w-full max-w-[1680px]">
        <aside className="sticky top-0 hidden h-screen w-[260px] shrink-0 flex-col border-r border-[#12294a] bg-[#0b1b33] px-4 py-5 lg:flex">
          <div className="px-2">
            <Brand />
          </div>

          <div className="mt-8 rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <p className="text-[10px] uppercase tracking-[0.22em] text-slate-500">Workspace</p>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-blue-400/25 bg-blue-500/15 text-[10px] font-semibold text-blue-200">
                {getInitials(session.organization.name)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-100">
                  {session.organization.name}
                </p>
                <p className="truncate text-[11px] text-slate-400">{session.role.name}</p>
              </div>
            </div>
          </div>

          <nav className="mt-7 space-y-1">
            <p className="px-3 pb-2 text-[10px] uppercase tracking-[0.24em] text-slate-500">
              Panel
            </p>
            {visibleWorkspaceModules.map((module) => (
              <SidebarLink
                key={module.to}
                to={module.to}
                label={module.label}
                icon={module.icon}
                end={module.end}
              />
            ))}
          </nav>

          <nav className="mt-7 space-y-1">
            <p className="px-3 pb-2 text-[10px] uppercase tracking-[0.24em] text-slate-500">
              Módulos
            </p>
            {upcomingModules.map((module) => (
              <div
                key={module.label}
                aria-disabled="true"
                className="flex cursor-default items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-500"
              >
                <Icon name={module.icon} className="size-[18px] text-slate-600" />
                {module.label}
                <span className="ml-auto rounded-full border border-white/10 px-2 py-0.5 text-[9px] uppercase tracking-wider text-slate-500">
                  Pronto
                </span>
              </div>
            ))}
          </nav>

          <div className="mt-auto rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-blue-400/25 bg-blue-500/15 text-xs font-semibold text-blue-200">
                {getInitials(session.user.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-100">{session.user.name}</p>
                <p className="truncate text-[11px] text-slate-400">{session.user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
                aria-label="Cerrar sesión"
              >
                <Icon name="logout" className="size-4" />
              </button>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#12294a] bg-[#0b1b33] px-4 py-3 lg:hidden">
            <Brand compact />
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg border border-blue-400/25 bg-blue-500/15 text-[10px] font-semibold text-blue-200">
                {getInitials(session.user.name)}
              </span>
              <button
                type="button"
                onClick={() => void logout()}
                className="grid size-9 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:text-white"
                aria-label="Cerrar sesión"
              >
                <Icon name="logout" className="size-4" />
              </button>
            </div>
          </header>

          <div className="flex gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2.5 lg:hidden">
            {visibleWorkspaceModules.map((module) => (
              <NavLink
                key={module.to}
                to={module.to}
                end={module.end}
                className={({ isActive }) =>
                  `inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? "border-blue-200 bg-blue-50 text-blue-700"
                      : "border-slate-200 text-slate-500 hover:bg-slate-50"
                  }`
                }
              >
                <Icon name={module.icon} className="size-3.5" />
                {module.label}
              </NavLink>
            ))}
          </div>

          <main className="mx-auto w-full max-w-[1440px] px-4 pb-14 pt-7 sm:px-6 lg:px-10 lg:pb-20 lg:pt-10">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}

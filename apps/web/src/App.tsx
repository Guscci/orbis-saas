import {
  API_VERSION,
  APP_DESCRIPTION,
  APP_NAME,
  USER_ROLES,
  USER_ROLE_LABELS,
  type ApiHealth,
} from "@orbis/shared";
import { useEffect, useState } from "react";

const modules = [
  { name: "Clientes", description: "CRM y contactos", code: "01" },
  { name: "Inventario", description: "Productos y existencias", code: "02" },
  { name: "Ventas", description: "Pedidos y transacciones", code: "03" },
  { name: "Reportes", description: "Indicadores y estadísticas", code: "04" },
  { name: "Seguridad", description: "Roles y permisos", code: "05" },
  { name: "Auditoría", description: "Historial de actividad", code: "06" },
] as const;

type ApiStatus = "loading" | "online" | "offline";

const statusCopy: Record<ApiStatus, { label: string; className: string; dot: string }> = {
  loading: {
    label: "Verificando API",
    className: "border-white/10 bg-white/5 text-white/60",
    dot: "bg-amber-300",
  },
  online: {
    label: "API conectada",
    className: "border-emerald-400/20 bg-emerald-400/10 text-emerald-200",
    dot: "bg-emerald-400",
  },
  offline: {
    label: "API no disponible",
    className: "border-rose-400/20 bg-rose-400/10 text-rose-200",
    dot: "bg-rose-400",
  },
};

export default function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>("loading");

  useEffect(() => {
    const controller = new AbortController();

    async function checkApi() {
      try {
        const response = await fetch("/api/health", { signal: controller.signal });

        if (!response.ok) {
          throw new Error("API health check failed");
        }

        const data = (await response.json()) as ApiHealth;
        setApiStatus(data.status === "ok" ? "online" : "offline");
      } catch {
        if (!controller.signal.aborted) {
          setApiStatus("offline");
        }
      }
    }

    void checkApi();

    return () => controller.abort();
  }, []);

  const status = statusCopy[apiStatus];

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#07080a] text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(52,211,153,0.14),transparent_34%),radial-gradient(circle_at_85%_10%,rgba(129,140,248,0.12),transparent_30%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-7">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-2xl border border-white/15 bg-white/5 text-sm font-semibold tracking-[0.2em] shadow-2xl shadow-emerald-950/40">
            OR
          </div>
          <div>
            <p className="text-sm font-semibold tracking-[0.28em]">{APP_NAME}</p>
            <p className="text-[10px] uppercase tracking-[0.22em] text-white/40">
              {APP_DESCRIPTION}
            </p>
          </div>
        </div>

        <div
          className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${status.className}`}
        >
          <span
            className={`size-1.5 rounded-full ${status.dot} ${apiStatus === "loading" ? "animate-pulse" : ""}`}
          />
          {status.label}
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-20">
        <section className="grid gap-14 pt-16 lg:grid-cols-[1.35fr_0.65fr] lg:items-end lg:pt-24">
          <div>
            <p className="mb-6 text-xs font-medium uppercase tracking-[0.35em] text-emerald-300/80">
              Business management platform
            </p>
            <h1 className="max-w-3xl text-5xl font-semibold leading-[1.05] tracking-[-0.04em] sm:text-6xl lg:text-7xl">
              Toda tu empresa.
              <span className="block bg-gradient-to-r from-white via-white/80 to-white/35 bg-clip-text text-transparent">
                Un solo lugar.
              </span>
            </h1>
            <p className="mt-7 max-w-xl text-base leading-7 text-white/55 sm:text-lg">
              Operaciones, inventario, ventas, finanzas y equipo conectados en una plataforma
              multiempresa construida para crecer sin perder el control.
            </p>

            <div className="mt-9 flex flex-wrap gap-2">
              {USER_ROLES.map((role) => (
                <span
                  key={role}
                  className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-white/60"
                >
                  {USER_ROLE_LABELS[role]}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-6 backdrop-blur-xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.24em] text-white/35">
                  Estado del sistema
                </p>
                <p className="mt-3 text-2xl font-medium tracking-tight">Fundamentos listos</p>
              </div>
              <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-emerald-200">
                v{API_VERSION}
              </span>
            </div>

            <dl className="mt-8 space-y-4 text-sm">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <dt className="text-white/40">Arquitectura</dt>
                <dd className="text-white/75">Monolito modular</dd>
              </div>
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <dt className="text-white/40">Aislamiento</dt>
                <dd className="text-white/75">Multi-tenant</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-white/40">Base de datos</dt>
                <dd className="text-white/75">PostgreSQL</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="mt-24 lg:mt-32">
          <div className="mb-8 flex items-end justify-between gap-6">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-white/35">Módulos</p>
              <h2 className="mt-3 text-2xl font-medium tracking-tight sm:text-3xl">
                Un sistema, seis frentes.
              </h2>
            </div>
            <p className="hidden max-w-xs text-right text-sm leading-6 text-white/40 sm:block">
              Cada módulo comparte contratos, permisos y el mismo contexto de empresa.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((module) => (
              <article
                key={module.code}
                className="group rounded-2xl border border-white/10 bg-white/[0.025] p-5 transition duration-300 hover:-translate-y-0.5 hover:border-emerald-300/25 hover:bg-white/[0.045]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-white/30">{module.code}</span>
                  <span className="size-1.5 rounded-full bg-white/15 transition group-hover:bg-emerald-300" />
                </div>
                <h3 className="mt-8 text-lg font-medium tracking-tight">{module.name}</h3>
                <p className="mt-1 text-sm text-white/40">{module.description}</p>
              </article>
            ))}
          </div>
        </section>

        <footer className="mt-20 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-white/35 sm:flex-row sm:items-center sm:justify-between">
          <p>{APP_NAME} · Etapa 1 de 12 · Repositorio y entorno</p>
          <p>React · TypeScript · Fastify · PostgreSQL · Prisma · Docker</p>
        </footer>
      </main>
    </div>
  );
}

import type {
  DashboardFinancials,
  DashboardLowStockProduct,
  DashboardRecentOrder,
  DashboardSummary,
  OrderStatus,
} from "@orbis/shared";
import { useEffect, useState } from "react";
import { useAuth } from "../auth/context";
import { Icon, type IconName } from "../components/Icon";
import { toApiRequestError } from "../lib/api";
import {
  firstName,
  formatDate,
  formatLongDate,
  formatMoney,
  formatNumber,
  getGreeting,
} from "../lib/format";

const orderStatusStyles: Record<OrderStatus, string> = {
  DRAFT: "border-slate-200 bg-slate-50 text-slate-500",
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  CONFIRMED: "border-blue-200 bg-blue-50 text-blue-700",
  COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  CANCELED: "border-red-200 bg-red-50 text-red-700",
};

const orderStatusLabels: Record<OrderStatus, string> = {
  DRAFT: "Borrador",
  PENDING: "Pendiente",
  CONFIRMED: "Confirmado",
  COMPLETED: "Completado",
  CANCELED: "Cancelado",
};

function KpiCard({
  label,
  value,
  detail,
  icon,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  icon: IconName;
  tone: "emerald" | "indigo" | "amber" | "sky";
}) {
  const tones = {
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-700",
    indigo: "border-blue-200 bg-blue-50 text-blue-700",
    amber: "border-amber-200 bg-amber-50 text-amber-700",
    sky: "border-sky-200 bg-sky-50 text-sky-700",
  };

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow-md">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
            {label}
          </p>
          <p className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-slate-900">{value}</p>
          <p className="mt-1 text-xs text-slate-400">{detail}</p>
        </div>
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-lg border ${tones[tone]}`}
        >
          <Icon name={icon} className="size-[17px]" />
        </span>
      </div>
    </article>
  );
}

function FinancialPanel({ financials }: { financials: DashboardFinancials }) {
  const maximum = Math.max(
    1,
    ...financials.series.flatMap((point) => [Number(point.revenue), Number(point.expenses)]),
  );
  const revenue = Number(financials.revenueThisMonth);
  const net = Number(financials.netThisMonth);
  const margin = revenue > 0 ? (net / revenue) * 100 : 0;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">Finanzas</p>
          <h2 className="mt-2 text-lg font-medium tracking-tight text-slate-900">
            Ingresos y gastos
          </h2>
        </div>
        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-medium text-slate-500">
          {financials.currency} · 6 meses
        </span>
      </div>

      <div className="mt-7 grid gap-6 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <p className="text-xs text-slate-500">Ingresos del mes</p>
          <p className="mt-2 text-4xl font-semibold tracking-[-0.04em] text-slate-900 sm:text-[2.65rem]">
            {formatMoney(financials.revenueThisMonth, financials.currency)}
          </p>
        </div>
        <div className="flex flex-wrap gap-5 sm:justify-end">
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-slate-400">Gastos</p>
            <p className="mt-1 text-sm font-medium text-slate-600">
              {formatMoney(financials.expensesThisMonth, financials.currency)}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-slate-400">Utilidad</p>
            <p
              className={`mt-1 text-sm font-medium ${net >= 0 ? "text-emerald-600" : "text-red-600"}`}
            >
              {formatMoney(financials.netThisMonth, financials.currency)}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-slate-400">Margen</p>
            <p
              className={`mt-1 text-sm font-medium ${margin >= 0 ? "text-emerald-600" : "text-red-600"}`}
            >
              {margin.toFixed(0)}%
            </p>
          </div>
        </div>
      </div>

      <div className="mt-8">
        <div className="flex h-44 items-end gap-2.5 sm:gap-4">
          {financials.series.map((point) => {
            const revenueHeight = Math.max((Number(point.revenue) / maximum) * 100, 2);
            const expenseHeight = Math.max((Number(point.expenses) / maximum) * 100, 2);

            return (
              <div key={point.month} className="flex min-w-0 flex-1 flex-col items-center gap-2.5">
                <div className="flex h-36 w-full items-end justify-center gap-1">
                  <div
                    className="w-2.5 rounded-full bg-blue-600 transition-all sm:w-3"
                    style={{ height: `${revenueHeight}%` }}
                    title={`Ingresos ${point.label}: ${formatMoney(point.revenue, financials.currency)}`}
                  />
                  <div
                    className="w-2.5 rounded-full bg-slate-300 transition-all sm:w-3"
                    style={{ height: `${expenseHeight}%` }}
                    title={`Gastos ${point.label}: ${formatMoney(point.expenses, financials.currency)}`}
                  />
                </div>
                <span className="truncate text-[10px] uppercase tracking-wider text-slate-400">
                  {point.label}
                </span>
              </div>
            );
          })}
        </div>
        <div className="mt-5 flex items-center gap-5 border-t border-slate-200 pt-4 text-[11px] text-slate-500">
          <span className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-blue-600" />
            Ingresos
          </span>
          <span className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-slate-400" />
            Gastos
          </span>
        </div>
      </div>
    </section>
  );
}

function LowStockPanel({
  products,
  total,
}: {
  products: DashboardLowStockProduct[];
  total: number;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">Inventario</p>
          <h2 className="mt-2 text-lg font-medium tracking-tight text-slate-900">Stock bajo</h2>
        </div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-medium text-amber-700">
          {formatNumber(total)} alerta{total === 1 ? "" : "s"}
        </span>
      </div>

      {products.length === 0 ? (
        <div className="mt-7 rounded-lg border border-dashed border-slate-300 px-4 py-9 text-center">
          <span className="mx-auto grid size-9 place-items-center rounded-lg bg-blue-50 text-blue-700">
            <Icon name="box" className="size-4" />
          </span>
          <p className="mt-3 text-sm text-slate-600">Todo el inventario está en orden.</p>
          <p className="mt-1 text-xs text-slate-400">No hay productos por debajo del mínimo.</p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {products.map((product) => {
            const ratio = product.minStock > 0 ? product.stock / product.minStock : 0;

            return (
              <div key={product.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">{product.name}</p>
                    <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                      {product.sku}
                    </p>
                  </div>
                  <p className="shrink-0 text-xs text-slate-500">
                    <span className="font-medium text-amber-600">{product.stock}</span>
                    <span className="text-slate-400"> / min {product.minStock}</span>
                  </p>
                </div>
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-amber-500"
                    style={{ width: `${Math.max(8, Math.min(ratio, 1) * 100)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function RecentOrders({ orders }: { orders: DashboardRecentOrder[] }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-end justify-between gap-4 px-5 pb-4 pt-5 sm:px-6 sm:pt-6">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">Ventas</p>
          <h2 className="mt-2 text-lg font-medium tracking-tight text-slate-900">
            Pedidos recientes
          </h2>
        </div>
        <span className="text-[11px] text-slate-400">Últimos {orders.length}</span>
      </div>

      {orders.length === 0 ? (
        <div className="border-t border-slate-200 px-6 py-14 text-center text-sm text-slate-500">
          Todavía no hay pedidos registrados.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-y border-slate-200 text-[10px] uppercase tracking-[0.16em] text-slate-400">
                <th className="px-5 py-3 font-medium sm:px-6">Pedido</th>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                <th className="px-4 py-3 font-medium">Fecha</th>
                <th className="px-5 py-3 text-right font-medium sm:px-6">Total</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr
                  key={order.id}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                >
                  <td className="px-5 py-4 font-mono text-xs text-slate-500 sm:px-6">
                    {order.number}
                  </td>
                  <td className="px-4 py-4 text-sm text-slate-700">
                    {order.customerName ?? "Sin cliente"}
                  </td>
                  <td className="px-4 py-4">
                    <span
                      className={`inline-flex rounded-full border px-2 py-1 text-[10px] font-medium ${orderStatusStyles[order.status]}`}
                    >
                      {orderStatusLabels[order.status]}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-xs text-slate-400">
                    {formatDate(order.placedAt ?? order.createdAt)}
                  </td>
                  <td className="px-5 py-4 text-right text-sm font-medium text-slate-800 sm:px-6">
                    {formatMoney(order.total, order.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-20 rounded-xl bg-slate-200/70" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-32 rounded-xl bg-slate-200/70" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="h-[380px] rounded-xl bg-slate-200/70" />
        <div className="h-[380px] rounded-xl bg-slate-200/70" />
      </div>
      <div className="h-64 rounded-xl bg-slate-200/70" />
    </div>
  );
}

export function DashboardPage() {
  const { session, apiFetch } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadSummary() {
      setIsLoading(true);
      setError(null);

      try {
        const response = await apiFetch("/v1/dashboard/summary");

        if (!response.ok) {
          throw await toApiRequestError(response, "No pudimos cargar el dashboard.");
        }

        const data = (await response.json()) as DashboardSummary;

        if (active) {
          setSummary(data);
        }
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "No pudimos cargar la información del dashboard.",
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadSummary();

    return () => {
      active = false;
    };
  }, [apiFetch, reloadKey]);

  if (!session) {
    return null;
  }

  return (
    <div>
      <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">
            {formatLongDate()}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-slate-900 sm:text-4xl">
            {getGreeting()}, {firstName(session.user.name)}.
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
            Este es el pulso de <span className="text-slate-700">{session.organization.name}</span>{" "}
            hoy.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {summary && (
            <span className="hidden text-[11px] text-slate-400 sm:block">
              Actualizado{" "}
              {new Intl.DateTimeFormat("es-CO", {
                hour: "2-digit",
                minute: "2-digit",
              }).format(new Date(summary.generatedAt))}
            </span>
          )}
          <button
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={isLoading}
            className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-600 transition hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
          >
            <Icon name="refresh" className={`size-4 ${isLoading ? "animate-spin" : ""}`} />
            Actualizar
          </button>
        </div>
      </header>

      <div className="mt-7">
        {isLoading && !summary ? <DashboardSkeleton /> : null}

        {error && !isLoading && !summary ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-lg bg-red-100 text-red-600">
              <Icon name="alert" className="size-5" />
            </span>
            <h2 className="mt-4 text-lg font-medium text-slate-900">No pudimos cargar el panel</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((value) => value + 1)}
              className="mt-5 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
            >
              Reintentar
            </button>
          </div>
        ) : null}

        {summary ? (
          <div className="space-y-4">
            {error && !isLoading ? (
              <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">
                <Icon name="alert" className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <p>
                  No pudimos actualizar el panel. Se muestra la última información disponible:{" "}
                  {error}
                </p>
              </div>
            ) : null}

            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                label="Clientes"
                value={formatNumber(summary.metrics.customers)}
                detail="Clientes activos"
                icon="users"
                tone="indigo"
              />
              <KpiCard
                label="Productos"
                value={formatNumber(summary.metrics.activeProducts)}
                detail="Referencias activas"
                icon="box"
                tone="emerald"
              />
              <KpiCard
                label="Pedidos del mes"
                value={formatNumber(summary.metrics.ordersThisMonth)}
                detail="Sin cancelados"
                icon="receipt"
                tone="sky"
              />
              <KpiCard
                label="Equipo"
                value={
                  summary.metrics.teamMembers === null
                    ? "—"
                    : formatNumber(summary.metrics.teamMembers)
                }
                detail={
                  summary.metrics.teamMembers === null
                    ? "Permiso de equipo requerido"
                    : "Miembros activos"
                }
                icon="shield"
                tone="amber"
              />
            </section>

            <div className="grid gap-4 xl:grid-cols-[1.35fr_0.65fr]">
              {summary.financials ? (
                <FinancialPanel financials={summary.financials} />
              ) : (
                <section className="grid min-h-[300px] place-items-center rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                  <div>
                    <span className="mx-auto grid size-11 place-items-center rounded-lg bg-slate-100 text-slate-500">
                      <Icon name="wallet" className="size-5" />
                    </span>
                    <h2 className="mt-4 text-lg font-medium text-slate-800">
                      Finanzas restringidas
                    </h2>
                    <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
                      Tu rol no tiene el permiso <span className="font-mono">reports.read</span>{" "}
                      para consultar ingresos y gastos.
                    </p>
                  </div>
                </section>
              )}

              <LowStockPanel
                products={summary.lowStockProducts}
                total={summary.metrics.lowStockProducts}
              />
            </div>

            <RecentOrders orders={summary.recentOrders} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

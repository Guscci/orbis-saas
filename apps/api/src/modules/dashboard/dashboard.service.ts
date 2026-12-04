import type {
  DashboardFinancialPoint,
  DashboardFinancials,
  DashboardLowStockProduct,
  DashboardRecentOrder,
  DashboardSummary,
} from "@orbis/shared";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import type { AuthContext } from "../auth/auth.types";

const financialOrderStatuses = ["CONFIRMED", "COMPLETED"] as const;
const monthLabelFormatter = new Intl.DateTimeFormat("es-CO", {
  month: "short",
  timeZone: "UTC",
});

interface MonthBucket {
  month: string;
  label: string;
  start: Date;
  revenue: Prisma.Decimal;
  expenses: Prisma.Decimal;
}

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function createMonthBuckets(now: Date): MonthBucket[] {
  return Array.from({ length: 6 }, (_, index) => {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));

    return {
      month: monthKey(start),
      label: monthLabelFormatter.format(start).replace(".", ""),
      start,
      revenue: new Prisma.Decimal(0),
      expenses: new Prisma.Decimal(0),
    };
  });
}

async function getFinancials(
  organizationId: string,
  currency: string,
  now: Date,
): Promise<DashboardFinancials> {
  const buckets = createMonthBuckets(now);
  const seriesStart =
    buckets[0]?.start ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

  const [orders, expenses] = await Promise.all([
    prisma.order.findMany({
      where: {
        organizationId,
        status: { in: [...financialOrderStatuses] },
        placedAt: { gte: seriesStart, lt: nextMonthStart },
      },
      select: { total: true, placedAt: true },
    }),
    prisma.expense.findMany({
      where: {
        organizationId,
        status: "PAID",
        incurredAt: { gte: seriesStart, lt: nextMonthStart },
      },
      select: { amount: true, incurredAt: true },
    }),
  ]);

  const bucketsByMonth = new Map(buckets.map((bucket) => [bucket.month, bucket]));

  for (const order of orders) {
    if (!order.placedAt) {
      continue;
    }

    const bucket = bucketsByMonth.get(monthKey(order.placedAt));

    if (bucket) {
      bucket.revenue = bucket.revenue.add(order.total);
    }
  }

  for (const expense of expenses) {
    const bucket = bucketsByMonth.get(monthKey(expense.incurredAt));

    if (bucket) {
      bucket.expenses = bucket.expenses.add(expense.amount);
    }
  }

  const currentMonth = bucketsByMonth.get(monthKey(now));
  const revenueThisMonth = currentMonth?.revenue ?? new Prisma.Decimal(0);
  const expensesThisMonth = currentMonth?.expenses ?? new Prisma.Decimal(0);

  const series: DashboardFinancialPoint[] = buckets.map((bucket) => ({
    month: bucket.month,
    label: bucket.label,
    revenue: bucket.revenue.toFixed(2),
    expenses: bucket.expenses.toFixed(2),
  }));

  return {
    currency,
    revenueThisMonth: revenueThisMonth.toFixed(2),
    expensesThisMonth: expensesThisMonth.toFixed(2),
    netThisMonth: revenueThisMonth.sub(expensesThisMonth).toFixed(2),
    series,
  };
}

function toRecentOrder(
  order: Prisma.OrderGetPayload<{ include: { customer: { select: { name: true } } } }>,
): DashboardRecentOrder {
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    customerName: order.customer?.name ?? null,
    total: order.total.toFixed(2),
    currency: order.currency,
    placedAt: order.placedAt?.toISOString() ?? null,
    createdAt: order.createdAt.toISOString(),
  };
}

export async function getDashboardSummary(auth: AuthContext): Promise<DashboardSummary> {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const canViewFinancials = auth.permissions.includes("reports.read");
  const canViewTeam = auth.permissions.includes("users.read");

  const [
    organization,
    customers,
    activeProducts,
    lowStockCandidates,
    ordersThisMonth,
    recentOrders,
    teamMembers,
  ] = await Promise.all([
    prisma.organization.findUniqueOrThrow({
      where: { id: auth.organizationId },
      select: { currency: true },
    }),
    prisma.customer.count({
      where: { organizationId: auth.organizationId, isActive: true },
    }),
    prisma.product.count({
      where: { organizationId: auth.organizationId, isActive: true },
    }),
    prisma.product.findMany({
      where: { organizationId: auth.organizationId, isActive: true },
      select: { id: true, name: true, sku: true, stock: true, minStock: true },
    }),
    prisma.order.count({
      where: {
        organizationId: auth.organizationId,
        status: { not: "CANCELED" },
        placedAt: { gte: monthStart, lt: nextMonthStart },
      },
    }),
    prisma.order.findMany({
      where: { organizationId: auth.organizationId },
      include: { customer: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    canViewTeam
      ? prisma.membership.count({
          where: { organizationId: auth.organizationId, status: "ACTIVE" },
        })
      : Promise.resolve(null),
  ]);

  const lowStock = lowStockCandidates
    .filter((product) => product.stock <= product.minStock)
    .sort((left, right) => left.stock - right.stock || left.name.localeCompare(right.name));
  const lowStockProducts: DashboardLowStockProduct[] = lowStock.slice(0, 5);
  const financials = canViewFinancials
    ? await getFinancials(auth.organizationId, organization.currency, now)
    : null;

  return {
    generatedAt: now.toISOString(),
    period: {
      from: monthStart.toISOString(),
      to: nextMonthStart.toISOString(),
    },
    metrics: {
      customers,
      activeProducts,
      lowStockProducts: lowStock.length,
      ordersThisMonth,
      teamMembers,
    },
    financials,
    recentOrders: recentOrders.map(toRecentOrder),
    lowStockProducts,
  };
}

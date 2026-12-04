import { ORDER_STATUSES } from "@orbis/shared";
import { z } from "zod";

export const dashboardSummarySchema = z.object({
  generatedAt: z.iso.datetime(),
  period: z.object({
    from: z.iso.datetime(),
    to: z.iso.datetime(),
  }),
  metrics: z.object({
    customers: z.number().int().nonnegative(),
    activeProducts: z.number().int().nonnegative(),
    lowStockProducts: z.number().int().nonnegative(),
    ordersThisMonth: z.number().int().nonnegative(),
    teamMembers: z.number().int().nonnegative().nullable(),
  }),
  financials: z
    .object({
      currency: z.string(),
      revenueThisMonth: z.string(),
      expensesThisMonth: z.string(),
      netThisMonth: z.string(),
      series: z.array(
        z.object({
          month: z.string(),
          label: z.string(),
          revenue: z.string(),
          expenses: z.string(),
        }),
      ),
    })
    .nullable(),
  recentOrders: z.array(
    z.object({
      id: z.uuid(),
      number: z.string(),
      status: z.enum(ORDER_STATUSES),
      customerName: z.string().nullable(),
      total: z.string(),
      currency: z.string(),
      placedAt: z.iso.datetime().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
  lowStockProducts: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      sku: z.string(),
      stock: z.number().int(),
      minStock: z.number().int(),
    }),
  ),
});

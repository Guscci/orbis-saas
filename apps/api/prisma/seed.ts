import path from "node:path";
import { hash } from "@node-rs/argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { config as loadEnv } from "dotenv";
import { PrismaClient } from "../generated/prisma/client";

loadEnv({
  path: path.resolve(import.meta.dirname, "../../../.env"),
  quiet: true,
});

const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://orbis:orbis_dev_password@localhost:5432/orbis?schema=public";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const demoUser = {
  email: "demo@orbis.test",
  password: "Demo123456789!",
  name: "Usuario Demo",
  organizationName: "ORBIS Demo",
  organizationSlug: "orbis-demo",
};

const shouldSeedDemoData = process.env.SEED_DEMO_DATA === "true";

const permissions = [
  {
    slug: "organization.read",
    name: "Ver organización",
    module: "organization",
  },
  {
    slug: "organization.manage",
    name: "Administrar organización",
    module: "organization",
  },
  {
    slug: "organization.delete",
    name: "Eliminar organización",
    module: "organization",
  },
  {
    slug: "users.read",
    name: "Ver usuarios",
    module: "users",
  },
  {
    slug: "users.invite",
    name: "Invitar usuarios",
    module: "users",
  },
  {
    slug: "users.manage",
    name: "Administrar usuarios",
    module: "users",
  },
  {
    slug: "roles.read",
    name: "Ver roles",
    module: "roles",
  },
  {
    slug: "roles.manage",
    name: "Administrar roles",
    module: "roles",
  },
  {
    slug: "customers.read",
    name: "Ver clientes",
    module: "customers",
  },
  {
    slug: "customers.write",
    name: "Crear y editar clientes",
    module: "customers",
  },
  {
    slug: "customers.delete",
    name: "Eliminar clientes",
    module: "customers",
  },
  {
    slug: "customers.export",
    name: "Exportar clientes",
    module: "customers",
  },
  {
    slug: "products.read",
    name: "Ver productos",
    module: "products",
  },
  {
    slug: "products.write",
    name: "Crear y editar productos",
    module: "products",
  },
  {
    slug: "products.delete",
    name: "Eliminar productos",
    module: "products",
  },
  {
    slug: "inventory.read",
    name: "Ver inventario",
    module: "inventory",
  },
  {
    slug: "inventory.adjust",
    name: "Ajustar inventario",
    module: "inventory",
  },
  {
    slug: "orders.read",
    name: "Ver pedidos",
    module: "orders",
  },
  {
    slug: "orders.write",
    name: "Crear y editar pedidos",
    module: "orders",
  },
  {
    slug: "orders.cancel",
    name: "Cancelar pedidos",
    module: "orders",
  },
  {
    slug: "payments.read",
    name: "Ver pagos",
    module: "payments",
  },
  {
    slug: "payments.write",
    name: "Registrar pagos",
    module: "payments",
  },
  {
    slug: "expenses.read",
    name: "Ver gastos",
    module: "expenses",
  },
  {
    slug: "expenses.write",
    name: "Registrar gastos",
    module: "expenses",
  },
  {
    slug: "expenses.delete",
    name: "Eliminar gastos",
    module: "expenses",
  },
  {
    slug: "reports.read",
    name: "Ver reportes",
    module: "reports",
  },
  {
    slug: "reports.export",
    name: "Exportar reportes",
    module: "reports",
  },
  {
    slug: "audit.read",
    name: "Ver auditoría",
    module: "audit",
  },
  {
    slug: "notifications.read",
    name: "Ver notificaciones",
    module: "notifications",
  },
  {
    slug: "subscriptions.manage",
    name: "Administrar suscripción",
    module: "subscriptions",
  },
] as const;

const roleDefinitions = [
  {
    slug: "OWNER",
    name: "Owner",
    description: "Control total de la organización.",
    permissions: permissions.map((permission) => permission.slug),
  },
  {
    slug: "ADMIN",
    name: "Admin",
    description: "Administración general de la organización.",
    permissions: permissions
      .map((permission) => permission.slug)
      .filter((slug) => slug !== "organization.delete" && slug !== "subscriptions.manage"),
  },
  {
    slug: "MANAGER",
    name: "Manager",
    description: "Gestión de operaciones y finanzas.",
    permissions: [
      "organization.read",
      "users.read",
      "customers.read",
      "customers.write",
      "customers.export",
      "products.read",
      "products.write",
      "inventory.read",
      "inventory.adjust",
      "orders.read",
      "orders.write",
      "orders.cancel",
      "payments.read",
      "payments.write",
      "expenses.read",
      "expenses.write",
      "reports.read",
      "reports.export",
      "notifications.read",
    ],
  },
  {
    slug: "EMPLOYEE",
    name: "Employee",
    description: "Funciones operativas autorizadas.",
    permissions: [
      "organization.read",
      "customers.read",
      "products.read",
      "inventory.read",
      "orders.read",
      "orders.write",
      "notifications.read",
    ],
  },
] as const;

function demoDate(now: Date, monthOffset: number, preferredDay: number): Date {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + monthOffset;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = monthOffset === 0 ? Math.min(preferredDay, now.getUTCDate()) : preferredDay;
  const candidate = new Date(Date.UTC(year, month, Math.min(day, lastDay), 12));

  return candidate > now ? new Date(now.getTime() - 60 * 60 * 1000) : candidate;
}

async function seedDemoData() {
  if (!shouldSeedDemoData) {
    console.log("Demo data skipped: set SEED_DEMO_DATA=true to enable it.");
    return;
  }

  const ownerRole = await prisma.role.findUniqueOrThrow({
    where: { slug: "OWNER" },
    select: { id: true },
  });
  const passwordHash = await hash(demoUser.password, {
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  const user = await prisma.user.upsert({
    where: { email: demoUser.email },
    update: {
      name: demoUser.name,
      passwordHash,
      status: "ACTIVE",
    },
    create: {
      email: demoUser.email,
      name: demoUser.name,
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });

  const organization = await prisma.organization.upsert({
    where: { slug: demoUser.organizationSlug },
    update: {
      name: demoUser.organizationName,
      status: "ACTIVE",
    },
    create: {
      name: demoUser.organizationName,
      slug: demoUser.organizationSlug,
      currency: "COP",
      timezone: "America/Bogota",
      taxRate: 0.19,
    },
  });

  await prisma.membership.upsert({
    where: {
      organizationId_userId: {
        organizationId: organization.id,
        userId: user.id,
      },
    },
    update: {
      roleId: ownerRole.id,
      status: "ACTIVE",
    },
    create: {
      organizationId: organization.id,
      userId: user.id,
      roleId: ownerRole.id,
    },
  });

  const existingOrders = await prisma.order.count({
    where: { organizationId: organization.id },
  });

  if (existingOrders > 0) {
    console.log(`Demo user ready: ${demoUser.email}. Demo data already exists.`);
    return;
  }

  const now = new Date();
  const categories = new Map<string, string>();

  for (const name of ["Tecnología", "Oficina", "Accesorios"]) {
    const category = await prisma.category.upsert({
      where: {
        organizationId_name: {
          organizationId: organization.id,
          name,
        },
      },
      update: {},
      create: {
        organizationId: organization.id,
        name,
      },
    });
    categories.set(name, category.id);
  }

  const customers = await Promise.all(
    [
      {
        name: "Comercial Andina",
        email: "compras@andina.test",
        taxId: "900123456-1",
        city: "Bogotá",
      },
      {
        name: "Estudio Norte",
        email: "hola@estudionorte.test",
        taxId: "900234567-2",
        city: "Medellín",
      },
      {
        name: "Café Central",
        email: "admin@cafecentral.test",
        taxId: "900345678-3",
        city: "Cali",
      },
      {
        name: "Distribuidora Pacífico",
        email: "ventas@dpacifico.test",
        taxId: "900456789-4",
        city: "Barranquilla",
      },
      {
        name: "Taller Creativo",
        email: "equipo@tallercreativo.test",
        taxId: "900567890-5",
        city: "Bogotá",
      },
    ].map((customer) =>
      prisma.customer.upsert({
        where: {
          organizationId_taxId: {
            organizationId: organization.id,
            taxId: customer.taxId,
          },
        },
        update: {
          name: customer.name,
          email: customer.email,
          city: customer.city,
          isActive: true,
        },
        create: {
          organizationId: organization.id,
          ...customer,
        },
      }),
    ),
  );

  const productDefinitions = [
    {
      name: "Laptop Pro 14",
      sku: "ORB-001",
      category: "Tecnología",
      purchasePrice: 2800000,
      salePrice: 3499000,
      stock: 8,
      minStock: 3,
    },
    {
      name: "Monitor 27 4K",
      sku: "ORB-002",
      category: "Tecnología",
      purchasePrice: 900000,
      salePrice: 1299000,
      stock: 12,
      minStock: 4,
    },
    {
      name: "Teclado mecánico",
      sku: "ORB-003",
      category: "Accesorios",
      purchasePrice: 95000,
      salePrice: 189000,
      stock: 3,
      minStock: 5,
    },
    {
      name: "Mouse ergonómico",
      sku: "ORB-004",
      category: "Accesorios",
      purchasePrice: 110000,
      salePrice: 199000,
      stock: 18,
      minStock: 5,
    },
    {
      name: "Silla ergonómica",
      sku: "ORB-005",
      category: "Oficina",
      purchasePrice: 1450000,
      salePrice: 2399000,
      stock: 2,
      minStock: 4,
    },
    {
      name: "Base para portátil",
      sku: "ORB-006",
      category: "Oficina",
      purchasePrice: 62000,
      salePrice: 129000,
      stock: 25,
      minStock: 6,
    },
  ] as const;

  const products = await Promise.all(
    productDefinitions.map((product) =>
      prisma.product.upsert({
        where: {
          organizationId_sku: {
            organizationId: organization.id,
            sku: product.sku,
          },
        },
        update: {
          name: product.name,
          categoryId: categories.get(product.category),
          purchasePrice: product.purchasePrice,
          salePrice: product.salePrice,
          stock: product.stock,
          minStock: product.minStock,
          isActive: true,
        },
        create: {
          organizationId: organization.id,
          categoryId: categories.get(product.category),
          name: product.name,
          sku: product.sku,
          purchasePrice: product.purchasePrice,
          salePrice: product.salePrice,
          stock: product.stock,
          minStock: product.minStock,
          isActive: true,
        },
      }),
    ),
  );

  const quantities = [2, 1, 3, 4, 1, 2, 1] as const;

  for (let index = 0; index < quantities.length; index += 1) {
    const product = products[index % products.length];
    const customer = customers[index % customers.length];
    const quantity = quantities[index] ?? 1;
    const monthOffset = index < 6 ? index - 5 : 0;
    const placedAt = demoDate(now, monthOffset, index < 6 ? 12 : 2);

    if (!product || !customer) {
      continue;
    }

    const subtotal = product.salePrice.mul(quantity);
    const taxAmount = subtotal.mul(0.19);
    const total = subtotal.add(taxAmount);

    await prisma.order.create({
      data: {
        organizationId: organization.id,
        customerId: customer.id,
        createdById: user.id,
        number: `DEMO-${String(index + 1).padStart(4, "0")}`,
        status: "COMPLETED",
        currency: "COP",
        subtotal,
        taxTotal: taxAmount,
        total,
        placedAt,
        notes: "Pedido de demostración",
        items: {
          create: [
            {
              organizationId: organization.id,
              productId: product.id,
              productName: product.name,
              sku: product.sku,
              quantity,
              unitPrice: product.salePrice,
              taxRate: 0.19,
              taxAmount,
              lineTotal: total,
            },
          ],
        },
        payments: {
          create: [
            {
              organizationId: organization.id,
              createdById: user.id,
              amount: total,
              currency: "COP",
              method: "TRANSFER",
              status: "COMPLETED",
              reference: `DEMO-PAY-${String(index + 1).padStart(4, "0")}`,
              paidAt: placedAt,
            },
          ],
        },
      },
    });
  }

  const expenseDefinitions = [
    { category: "Arriendo", description: "Arriendo oficina", amount: 1200000 },
    { category: "Marketing", description: "Campaña digital", amount: 850000 },
    { category: "Software", description: "Herramientas de operación", amount: 650000 },
    { category: "Logística", description: "Envíos del mes", amount: 980000 },
    { category: "Marketing", description: "Contenido y diseño", amount: 720000 },
    { category: "Software", description: "Servicios en la nube", amount: 610000 },
    { category: "Logística", description: "Mensajería urbana", amount: 430000 },
  ] as const;

  for (let index = 0; index < expenseDefinitions.length; index += 1) {
    const expense = expenseDefinitions[index];
    const monthOffset = index < 6 ? index - 5 : 0;
    const incurredAt = demoDate(now, monthOffset, index < 6 ? 8 : 1);

    if (!expense) {
      continue;
    }

    await prisma.expense.create({
      data: {
        organizationId: organization.id,
        createdById: user.id,
        category: expense.category,
        description: expense.description,
        amount: expense.amount,
        currency: "COP",
        method: "TRANSFER",
        status: "PAID",
        incurredAt,
        paidAt: incurredAt,
      },
    });
  }

  console.log(
    `Demo ready: ${demoUser.email}, ${customers.length} customers, ${products.length} products, ${quantities.length} orders.`,
  );
}

async function main() {
  for (const permission of permissions) {
    await prisma.permission.upsert({
      where: { slug: permission.slug },
      update: {
        name: permission.name,
        module: permission.module,
      },
      create: {
        slug: permission.slug,
        name: permission.name,
        module: permission.module,
      },
    });
  }

  for (const role of roleDefinitions) {
    await prisma.role.upsert({
      where: { slug: role.slug },
      update: {
        name: role.name,
        description: role.description,
        isSystem: true,
        permissions: {
          deleteMany: {},
          create: role.permissions.map((slug) => ({
            permission: { connect: { slug } },
          })),
        },
      },
      create: {
        slug: role.slug,
        name: role.name,
        description: role.description,
        isSystem: true,
        permissions: {
          create: role.permissions.map((slug) => ({
            permission: { connect: { slug } },
          })),
        },
      },
    });
  }

  await seedDemoData();

  console.log(
    `Seed completed: ${permissions.length} permissions and ${roleDefinitions.length} roles.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { config as loadEnv } from "dotenv";
import { PrismaClient } from "../generated/prisma/client";

loadEnv({
  path: path.resolve(import.meta.dirname, "../../.env"),
  quiet: true,
});

const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://orbis:orbis_dev_password@localhost:5432/orbis?schema=public";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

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

import type { CustomerListResponse, CustomerSummary } from "@orbis/shared";
import { useEffect, useState } from "react";
import { useAuth } from "../auth/context";
import { Icon } from "../components/Icon";
import { toApiRequestError } from "../lib/api";
import { formatDate, formatNumber, getInitials } from "../lib/format";

const PAGE_SIZE = 12;

type StatusFilter = "all" | "active" | "inactive";

type CustomerFormValues = {
  name: string;
  email: string;
  phone: string;
  taxId: string;
  city: string;
  address: string;
  notes: string;
  isActive: boolean;
};

const emptyCustomerForm: CustomerFormValues = {
  name: "",
  email: "",
  phone: "",
  taxId: "",
  city: "",
  address: "",
  notes: "",
  isActive: true,
};

function customerToForm(customer: CustomerSummary): CustomerFormValues {
  return {
    name: customer.name,
    email: customer.email ?? "",
    phone: customer.phone ?? "",
    taxId: customer.taxId ?? "",
    city: customer.city ?? "",
    address: customer.address ?? "",
    notes: customer.notes ?? "",
    isActive: customer.isActive,
  };
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-2 block text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500">
        {label}
      </span>
      {children}
    </label>
  );
}

const fieldClassName =
  "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

function CustomerFormDialog({
  customer,
  onClose,
  onSaved,
}: {
  customer: CustomerSummary | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { apiFetch } = useAuth();
  const [values, setValues] = useState<CustomerFormValues>(() =>
    customer ? customerToForm(customer) : emptyCustomerForm,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSaving) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSaving, onClose]);

  function setField<K extends keyof CustomerFormValues>(field: K, value: CustomerFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (values.name.trim().length < 2) {
      setError("El nombre del cliente debe tener al menos 2 caracteres.");
      return;
    }

    setIsSaving(true);

    try {
      const response = await apiFetch(customer ? `/v1/customers/${customer.id}` : "/v1/customers", {
        method: customer ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          email: values.email,
          phone: values.phone,
          taxId: values.taxId,
          city: values.city,
          address: values.address,
          notes: values.notes,
          isActive: values.isActive,
        }),
      });

      if (!response.ok) {
        throw await toApiRequestError(
          response,
          customer ? "No pudimos actualizar el cliente." : "No pudimos crear el cliente.",
        );
      }

      onSaved(customer ? "Cliente actualizado correctamente." : "Cliente creado correctamente.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pudimos guardar el cliente.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-form-title"
        className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:max-h-[90vh] sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6 sm:py-5">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-blue-700">CRM</p>
            <h2
              id="customer-form-title"
              className="mt-1.5 text-xl font-medium tracking-tight text-slate-900"
            >
              {customer ? "Editar cliente" : "Nuevo cliente"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {customer
                ? "Actualiza la información de contacto y su estado."
                : "Registra un contacto para tu organización."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40"
            aria-label="Cerrar formulario"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre" className="sm:col-span-2">
                <input
                  value={values.name}
                  onChange={(event) => setField("name", event.target.value)}
                  maxLength={150}
                  autoFocus
                  required
                  placeholder="Nombre del cliente o empresa"
                  className={fieldClassName}
                />
              </Field>

              <Field label="Correo electrónico">
                <input
                  type="email"
                  value={values.email}
                  onChange={(event) => setField("email", event.target.value)}
                  maxLength={255}
                  placeholder="cliente@empresa.com"
                  className={fieldClassName}
                />
              </Field>

              <Field label="Teléfono">
                <input
                  value={values.phone}
                  onChange={(event) => setField("phone", event.target.value)}
                  maxLength={30}
                  placeholder="+57 300 000 0000"
                  className={fieldClassName}
                />
              </Field>

              <Field label="Identificación tributaria">
                <input
                  value={values.taxId}
                  onChange={(event) => setField("taxId", event.target.value)}
                  maxLength={30}
                  placeholder="NIT / RUT"
                  className={fieldClassName}
                />
              </Field>

              <Field label="Ciudad">
                <input
                  value={values.city}
                  onChange={(event) => setField("city", event.target.value)}
                  maxLength={100}
                  placeholder="Bogotá"
                  className={fieldClassName}
                />
              </Field>

              <Field label="Dirección" className="sm:col-span-2">
                <input
                  value={values.address}
                  onChange={(event) => setField("address", event.target.value)}
                  maxLength={255}
                  placeholder="Dirección de contacto"
                  className={fieldClassName}
                />
              </Field>

              <Field label="Notas" className="sm:col-span-2">
                <textarea
                  value={values.notes}
                  onChange={(event) => setField("notes", event.target.value)}
                  maxLength={2000}
                  rows={3}
                  placeholder="Preferencias, condiciones de pago u otra información relevante"
                  className={`${fieldClassName} resize-none`}
                />
              </Field>
            </div>

            <label className="mt-5 flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5">
              <span>
                <span className="block text-sm font-medium text-slate-800">Cliente activo</span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Los clientes inactivos se conservan, pero no se ofrecen para nuevas ventas.
                </span>
              </span>
              <input
                type="checkbox"
                checked={values.isActive}
                onChange={(event) => setField("isActive", event.target.checked)}
                className="size-4 shrink-0 accent-blue-600"
              />
            </label>

            {error ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs leading-5 text-red-700"
              >
                <Icon name="alert" className="mt-0.5 size-4 shrink-0 text-red-600" />
                <p>{error}</p>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-4 sm:px-6">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? "Guardando..." : customer ? "Guardar cambios" : "Crear cliente"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DeactivateDialog({
  customer,
  isWorking,
  error,
  onCancel,
  onConfirm,
}: {
  customer: CustomerSummary;
  isWorking: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="deactivate-customer-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6"
      >
        <span className="grid size-10 place-items-center rounded-lg border border-red-200 bg-red-50 text-red-600">
          <Icon name="trash" className="size-4" />
        </span>
        <h2
          id="deactivate-customer-title"
          className="mt-4 text-lg font-medium tracking-tight text-slate-900"
        >
          Desactivar cliente
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          <span className="text-slate-800">{customer.name}</span> quedará inactivo. Su historial y
          pedidos se conservarán.
        </p>

        {error ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs leading-5 text-red-700"
          >
            <Icon name="alert" className="mt-0.5 size-4 shrink-0 text-red-600" />
            <p>{error}</p>
          </div>
        ) : null}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isWorking}
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isWorking}
            className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
          >
            {isWorking ? "Desactivando..." : "Desactivar"}
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-medium ${
        isActive
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-slate-200 bg-slate-50 text-slate-500"
      }`}
    >
      <span className={`size-1.5 rounded-full ${isActive ? "bg-emerald-500" : "bg-slate-400"}`} />
      {isActive ? "Activo" : "Inactivo"}
    </span>
  );
}

function CustomerActions({
  customer,
  canWrite,
  canDelete,
  isBusy,
  onEdit,
  onDeactivate,
  onReactivate,
}: {
  customer: CustomerSummary;
  canWrite: boolean;
  canDelete: boolean;
  isBusy: boolean;
  onEdit: (customer: CustomerSummary) => void;
  onDeactivate: (customer: CustomerSummary) => void;
  onReactivate: (customer: CustomerSummary) => void;
}) {
  if (!canWrite && !canDelete) {
    return null;
  }

  return (
    <div className="flex items-center justify-end gap-1.5">
      {canWrite ? (
        <button
          type="button"
          onClick={() => onEdit(customer)}
          disabled={isBusy}
          className="grid size-8 place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          aria-label={`Editar ${customer.name}`}
          title="Editar"
        >
          <Icon name="edit" className="size-3.5" />
        </button>
      ) : null}

      {customer.isActive && canDelete ? (
        <button
          type="button"
          onClick={() => onDeactivate(customer)}
          disabled={isBusy}
          className="grid size-8 place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
          aria-label={`Desactivar ${customer.name}`}
          title="Desactivar"
        >
          <Icon name="trash" className="size-3.5" />
        </button>
      ) : null}

      {!customer.isActive && canWrite ? (
        <button
          type="button"
          onClick={() => onReactivate(customer)}
          disabled={isBusy}
          className="grid size-8 place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-40"
          aria-label={`Reactivar ${customer.name}`}
          title="Reactivar"
        >
          <Icon name="refresh" className={`size-3.5 ${isBusy ? "animate-spin" : ""}`} />
        </button>
      ) : null}
    </div>
  );
}

function CustomerMobileCard({
  customer,
  actions,
}: {
  customer: CustomerSummary;
  actions: React.ReactNode;
}) {
  return (
    <article className="px-4 py-4">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-blue-100 bg-blue-50 text-xs font-semibold text-blue-700">
          {getInitials(customer.name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-800">{customer.name}</p>
              <p className="mt-0.5 truncate text-xs text-slate-400">
                {customer.email ?? "Sin correo registrado"}
              </p>
            </div>
            <StatusBadge isActive={customer.isActive} />
          </div>

          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
            <div>
              <dt className="text-slate-400">Identificación</dt>
              <dd className="mt-0.5 truncate text-slate-600">{customer.taxId ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Ciudad</dt>
              <dd className="mt-0.5 truncate text-slate-600">{customer.city ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Teléfono</dt>
              <dd className="mt-0.5 truncate text-slate-600">{customer.phone ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Actualizado</dt>
              <dd className="mt-0.5 text-slate-600">{formatDate(customer.updatedAt)}</dd>
            </div>
          </dl>

          {actions ? <div className="mt-3 border-t border-slate-200 pt-3">{actions}</div> : null}
        </div>
      </div>
    </article>
  );
}

function CustomersSkeleton() {
  return (
    <div className="animate-pulse divide-y divide-slate-100">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex items-center gap-4 px-5 py-4">
          <div className="size-10 rounded-lg bg-slate-200/70" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-40 rounded bg-slate-200/70" />
            <div className="h-2.5 w-56 rounded bg-slate-200/50" />
          </div>
          <div className="h-6 w-16 rounded-full bg-slate-200/50" />
        </div>
      ))}
    </div>
  );
}

export function CustomersPage() {
  const { session, apiFetch } = useAuth();
  const [data, setData] = useState<CustomerListResponse | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerSummary | null>(null);
  const [customerToDeactivate, setCustomerToDeactivate] = useState<CustomerSummary | null>(null);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);
  const [busyCustomerId, setBusyCustomerId] = useState<string | null>(null);

  const canWrite = session?.permissions.includes("customers.write") ?? false;
  const canDelete = session?.permissions.includes("customers.delete") ?? false;

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    if (!notice) {
      return;
    }

    const timeout = window.setTimeout(() => setNotice(null), 4500);

    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    let active = true;

    async function loadCustomers() {
      setIsLoading(true);
      setError(null);

      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });

      if (debouncedSearch) {
        params.set("search", debouncedSearch);
      }

      if (status !== "all") {
        params.set("status", status);
      }

      try {
        const response = await apiFetch(`/v1/customers?${params.toString()}`);

        if (!response.ok) {
          throw await toApiRequestError(response, "No pudimos cargar los clientes.");
        }

        const result = (await response.json()) as CustomerListResponse;

        if (active) {
          setData(result);

          if (result.items.length === 0 && result.page > 1 && result.total > 0) {
            setPage(Math.max(1, result.totalPages));
          }
        }
      } catch (caught) {
        if (active) {
          setError(caught instanceof Error ? caught.message : "No pudimos cargar los clientes.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadCustomers();

    return () => {
      active = false;
    };
  }, [apiFetch, debouncedSearch, page, reloadKey, status]);

  function openCreateForm() {
    setEditingCustomer(null);
    setIsFormOpen(true);
  }

  function openEditForm(customer: CustomerSummary) {
    setEditingCustomer(customer);
    setIsFormOpen(true);
  }

  function closeForm() {
    setIsFormOpen(false);
    setEditingCustomer(null);
  }

  function handleSaved(message: string) {
    closeForm();
    setPage(1);
    setNotice(message);
    setReloadKey((value) => value + 1);
  }

  function openDeactivateDialog(customer: CustomerSummary) {
    setDeactivateError(null);
    setCustomerToDeactivate(customer);
  }

  function closeDeactivateDialog() {
    if (isDeactivating) {
      return;
    }

    setDeactivateError(null);
    setCustomerToDeactivate(null);
  }

  async function confirmDeactivate() {
    if (!customerToDeactivate) {
      return;
    }

    setIsDeactivating(true);
    setDeactivateError(null);

    try {
      const response = await apiFetch(`/v1/customers/${customerToDeactivate.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw await toApiRequestError(response, "No pudimos desactivar el cliente.");
      }

      setNotice(`${customerToDeactivate.name} fue desactivado.`);
      setCustomerToDeactivate(null);
      setReloadKey((value) => value + 1);
    } catch (caught) {
      setDeactivateError(
        caught instanceof Error ? caught.message : "No pudimos desactivar el cliente.",
      );
    } finally {
      setIsDeactivating(false);
    }
  }

  async function reactivateCustomer(customer: CustomerSummary) {
    setBusyCustomerId(customer.id);
    setError(null);

    try {
      const response = await apiFetch(`/v1/customers/${customer.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: true }),
      });

      if (!response.ok) {
        throw await toApiRequestError(response, "No pudimos reactivar el cliente.");
      }

      setNotice(`${customer.name} fue reactivado.`);
      setReloadKey((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pudimos reactivar el cliente.");
    } finally {
      setBusyCustomerId(null);
    }
  }

  const customers = data?.items ?? [];
  const totalPages = Math.max(1, data?.totalPages ?? 1);
  const rangeStart = data && data.total > 0 ? (data.page - 1) * data.pageSize + 1 : 0;
  const rangeEnd = data ? Math.min(data.page * data.pageSize, data.total) : 0;

  return (
    <div>
      <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">CRM</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-slate-900 sm:text-4xl">
            Clientes
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
            Gestiona los contactos de{" "}
            <span className="text-slate-700">{session?.organization.name ?? "tu organización"}</span>{" "}
            y mantén su información al día.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={isLoading}
            className="grid size-10 place-items-center rounded-lg border border-slate-300 bg-white text-slate-500 transition hover:border-slate-400 hover:bg-slate-50 hover:text-slate-800 disabled:opacity-50"
            aria-label="Actualizar clientes"
            title="Actualizar"
          >
            <Icon name="refresh" className={`size-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
          {canWrite ? (
            <button
              type="button"
              onClick={openCreateForm}
              className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
            >
              <Icon name="plus" className="size-4" />
              Nuevo cliente
            </button>
          ) : null}
        </div>
      </header>

      {notice ? (
        <div
          role="status"
          className="mt-6 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-5 text-emerald-700"
        >
          <Icon name="check" className="mt-0.5 size-4 shrink-0 text-emerald-600" />
          <p className="flex-1">{notice}</p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-600/70 transition hover:text-emerald-700"
            aria-label="Cerrar aviso"
          >
            <Icon name="close" className="size-3.5" />
          </button>
        </div>
      ) : null}

      {error && data ? (
        <div className="mt-6 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-800">
          <Icon name="alert" className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <p>{error}</p>
        </div>
      ) : null}

      <section className="mt-7 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="relative w-full sm:max-w-xs">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Buscar por nombre, correo, NIT..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
            {(
              [
                ["all", "Todos"],
                ["active", "Activos"],
                ["inactive", "Inactivos"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setStatus(value);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  status === value
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {isLoading && !data ? <CustomersSkeleton /> : null}

        {error && !data && !isLoading ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-lg bg-red-50 text-red-600">
              <Icon name="alert" className="size-5" />
            </span>
            <h2 className="mt-4 text-lg font-medium text-slate-900">
              No pudimos cargar los clientes
            </h2>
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

        {data && customers.length === 0 && !isLoading ? (
          <div className="px-6 py-16 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-lg bg-slate-100 text-slate-400">
              <Icon name="users" className="size-5" />
            </span>
            <h2 className="mt-4 text-base font-medium text-slate-700">
              {debouncedSearch || status !== "all"
                ? "No encontramos clientes"
                : "Aún no hay clientes"}
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-400">
              {debouncedSearch || status !== "all"
                ? "Prueba con otra búsqueda o cambia el filtro de estado."
                : "Crea el primer cliente para empezar a construir tu CRM."}
            </p>
            {canWrite && !debouncedSearch && status === "all" ? (
              <button
                type="button"
                onClick={openCreateForm}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
              >
                <Icon name="plus" className="size-4" />
                Nuevo cliente
              </button>
            ) : null}
          </div>
        ) : null}

        {customers.length > 0 ? (
          <>
            <div className={`hidden md:block ${isLoading ? "opacity-60" : ""}`}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-[0.16em] text-slate-400">
                      <th className="px-5 py-3 font-medium sm:px-6">Cliente</th>
                      <th className="px-4 py-3 font-medium">Identificación</th>
                      <th className="px-4 py-3 font-medium">Ciudad</th>
                      <th className="px-4 py-3 font-medium">Estado</th>
                      <th className="px-4 py-3 font-medium">Actualizado</th>
                      <th className="px-5 py-3 text-right font-medium sm:px-6">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((customer) => (
                      <tr
                        key={customer.id}
                        className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                      >
                        <td className="px-5 py-4 sm:px-6">
                          <div className="flex items-center gap-3">
                            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-blue-100 bg-blue-50 text-[10px] font-semibold text-blue-700">
                              {getInitials(customer.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-slate-800">
                                {customer.name}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-slate-400">
                                {customer.email ?? "Sin correo registrado"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-xs text-slate-500">
                          {customer.taxId ?? "—"}
                        </td>
                        <td className="px-4 py-4 text-xs text-slate-500">{customer.city ?? "—"}</td>
                        <td className="px-4 py-4">
                          <StatusBadge isActive={customer.isActive} />
                        </td>
                        <td className="px-4 py-4 text-xs text-slate-400">
                          {formatDate(customer.updatedAt)}
                        </td>
                        <td className="px-5 py-4 sm:px-6">
                          <CustomerActions
                            customer={customer}
                            canWrite={canWrite}
                            canDelete={canDelete}
                            isBusy={busyCustomerId === customer.id}
                            onEdit={openEditForm}
                            onDeactivate={openDeactivateDialog}
                            onReactivate={(item) => void reactivateCustomer(item)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className={`divide-y divide-slate-100 md:hidden ${isLoading ? "opacity-60" : ""}`}>
              {customers.map((customer) => (
                <CustomerMobileCard
                  key={customer.id}
                  customer={customer}
                  actions={
                    canWrite || canDelete ? (
                      <CustomerActions
                        customer={customer}
                        canWrite={canWrite}
                        canDelete={canDelete}
                        isBusy={busyCustomerId === customer.id}
                        onEdit={openEditForm}
                        onDeactivate={openDeactivateDialog}
                        onReactivate={(item) => void reactivateCustomer(item)}
                      />
                    ) : null
                  }
                />
              ))}
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3.5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p>
                Mostrando {formatNumber(rangeStart)}–{formatNumber(rangeEnd)} de{" "}
                {formatNumber(data?.total ?? 0)} cliente{data?.total === 1 ? "" : "s"}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  disabled={page <= 1 || isLoading}
                  className="flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 disabled:opacity-30"
                >
                  <Icon name="chevronLeft" className="size-3.5" />
                  Anterior
                </button>
                <span className="px-1 text-slate-500">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                  disabled={page >= totalPages || isLoading}
                  className="flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 disabled:opacity-30"
                >
                  Siguiente
                  <Icon name="chevronRight" className="size-3.5" />
                </button>
              </div>
            </div>
          </>
        ) : null}
      </section>

      {isFormOpen ? (
        <CustomerFormDialog
          key={editingCustomer?.id ?? "new"}
          customer={editingCustomer}
          onClose={closeForm}
          onSaved={handleSaved}
        />
      ) : null}

      {customerToDeactivate ? (
        <DeactivateDialog
          customer={customerToDeactivate}
          isWorking={isDeactivating}
          error={deactivateError}
          onCancel={closeDeactivateDialog}
          onConfirm={() => void confirmDeactivate()}
        />
      ) : null}
    </div>
  );
}

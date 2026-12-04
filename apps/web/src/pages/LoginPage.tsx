import { APP_NAME } from "@orbis/shared";
import { type FormEvent, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Brand } from "../components/Brand";
import { Icon } from "../components/Icon";
import { useAuth } from "../auth/context";

export function LoginPage() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === "authenticated") {
    return <Navigate to="/" replace />;
  }

  const redirectTo =
    (location.state as { from?: string } | null)?.from &&
    (location.state as { from: string }).from !== "/login"
      ? (location.state as { from: string }).from
      : "/";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      await login(email, password);
      navigate(redirectTo, { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pudimos iniciar sesión.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto grid min-h-screen w-full max-w-[1500px] lg:grid-cols-[1.08fr_0.92fr]">
        <section className="flex flex-col bg-[#0b1b33] px-6 py-6 text-white sm:px-10 lg:px-14 lg:py-9">
          <Brand />

          <div className="my-auto max-w-2xl py-16 lg:py-20">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1.5 text-[11px] font-medium text-blue-200">
              <Icon name="sparkles" className="size-3.5" />
              Etapa 5 · Dashboard
            </div>

            <h1 className="max-w-xl text-5xl font-semibold leading-[1.03] tracking-[-0.045em] sm:text-6xl lg:text-[4.5rem]">
              El pulso de tu empresa,
              <span className="block text-blue-300">en una sola vista.</span>
            </h1>

            <p className="mt-7 max-w-lg text-base leading-7 text-slate-300 sm:text-lg">
              Clientes, inventario, pedidos y finanzas conectados en un espacio de trabajo
              multiempresa, seguro y claro.
            </p>

            <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
              {[
                { label: "Multiempresa", value: "Aislamiento" },
                { label: "Permisos", value: "Granular" },
                { label: "Operación", value: "En vivo" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5"
                >
                  <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">
                    {item.label}
                  </p>
                  <p className="mt-1.5 text-sm font-medium text-slate-200">{item.value}</p>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            {APP_NAME} · Plataforma de gestión empresarial
          </p>
        </section>

        <section className="flex items-center justify-center border-t border-slate-200 bg-slate-50 px-5 py-12 lg:border-l lg:border-t-0 lg:px-10">
          <div className="w-full max-w-[430px]">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div>
                <p className="text-[10px] uppercase tracking-[0.24em] text-blue-700">
                  Acceso seguro
                </p>
                <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                  Iniciar sesión
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Ingresa con tu cuenta para abrir el panel de tu organización.
                </p>
              </div>

              <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
                <div>
                  <label htmlFor="email" className="mb-2 block text-xs font-medium text-slate-600">
                    Correo electrónico
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="tu@empresa.com"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="password"
                    className="mb-2 block text-xs font-medium text-slate-600"
                  >
                    Contraseña
                  </label>
                  <input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700"
                  >
                    <Icon name="alert" className="mt-0.5 size-4 shrink-0 text-red-600" />
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={pending}
                  className="group flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {pending ? (
                    <>
                      <span className="size-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      Verificando
                    </>
                  ) : (
                    <>
                      Entrar al panel
                      <Icon
                        name="chevronRight"
                        className="size-4 transition group-hover:translate-x-0.5"
                      />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-6 border-t border-slate-200 pt-5">
                <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-blue-100 text-blue-700">
                    <Icon name="users" className="size-3.5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-500">
                      Usuario de demostración
                    </p>
                    <p className="mt-1 font-mono text-xs text-slate-700">demo@orbis.test</p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-400">
                      La contraseña está disponible en el README del proyecto.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <p className="mt-5 text-center text-[11px] leading-5 text-slate-400">
              Sesión protegida con access tokens de corta duración y refresh tokens rotativos.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

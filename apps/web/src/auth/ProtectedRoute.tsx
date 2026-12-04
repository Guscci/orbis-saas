import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Brand } from "../components/Brand";
import { useAuth } from "./context";

function AuthLoading() {
  return (
    <div className="grid min-h-screen place-items-center bg-[#0b1b33] text-white">
      <div className="flex flex-col items-center gap-5">
        <Brand />
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="size-1.5 animate-pulse rounded-full bg-blue-400" />
          Recuperando sesión
        </div>
      </div>
    </div>
  );
}

export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <AuthLoading />;
  }

  if (status === "anonymous") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}

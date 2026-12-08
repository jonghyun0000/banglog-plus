import { publicDashboardAllowed } from "../shared/release";
import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import App from "./app/App";
import { LanguageProvider } from "./app/language";
import "./styles/tokens.css";
const UsRepairGuide = lazy(() =>
  import("./features/jurisdiction/UsRepairGuide").then((module) => ({
    default: module.UsRepairGuide,
  })),
);
const Account = lazy(() =>
  import("./features/account/Account").then((module) => ({
    default: module.Account,
  })),
);
const PublicAdmin = lazy(() => import("./features/admin/PublicAdmin"));
const Admin = lazy(() => import("./features/admin/Admin"));
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense fallback={<p>화면을 불러오고 있어요.</p>}>
      {window.location.pathname === "/admin" ||
      window.location.pathname === "/admin/" ? (
        publicDashboardAllowed() &&
        !new URLSearchParams(window.location.search).has("manage") ? (
          <PublicAdmin />
        ) : (
          <Admin />
        )
      ) : (
        <LanguageProvider>
          <App Account={Account} UsRepairGuide={UsRepairGuide} />
        </LanguageProvider>
      )}
    </Suspense>
  </StrictMode>,
);

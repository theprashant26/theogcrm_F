import { Outlet, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";

import { LoginPage } from "../features/auth/LoginPage";
import { HomePage } from "../features/home/HomePage";
import { MembersPage } from "../features/settings/MembersPage";
import { SecurityPage } from "../features/settings/SecurityPage";
import { AppShell } from "../features/shell/AppShell";
import { NotFound } from "../features/shell/NotFound";
import { safeRedirect } from "../lib/redirect";

const rootRoute = createRootRoute({ component: Outlet });

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({ redirect: safeRedirect(search.redirect) }),
  component: LoginPage,
});

// Everything signed-in lives under the app shell, which sends signed-out visitors to /login.
const appRoute = createRoute({ getParentRoute: () => rootRoute, id: "app", component: AppShell });

const homeRoute = createRoute({ getParentRoute: () => appRoute, path: "/", component: HomePage });
const membersRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/members", component: MembersPage });
const securityRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/security", component: SecurityPage });

const routeTree = rootRoute.addChildren([loginRoute, appRoute.addChildren([homeRoute, membersRoute, securityRoute])]);

export const router = createRouter({ routeTree, defaultNotFoundComponent: NotFound });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

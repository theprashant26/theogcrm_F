import { Outlet, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";

import { LoginPage } from "../features/auth/LoginPage";
import { HomePage } from "../features/home/HomePage";
import { LeadPage } from "../features/leads/LeadPage";
import { AvailabilityPage } from "../features/distribution/AvailabilityPage";
import { DistributionPage } from "../features/distribution/DistributionPage";
import { LeadsPage } from "../features/leads/LeadsPage";
import { ProjectsPage } from "../features/projects/ProjectsPage";
import { MembersPage } from "../features/settings/MembersPage";
import { SecurityPage } from "../features/settings/SecurityPage";
import { WorkspaceSettingsPage } from "../features/settings/WorkspaceSettingsPage";
import { VisitsPage } from "../features/visits/VisitsPage";
import { AppShell } from "../features/shell/AppShell";
import { NotFound } from "../features/shell/NotFound";
import { isLeadView, type LeadView } from "../lib/leadViews";
import { safeRedirect } from "../lib/redirect";
import { isVisitTab, type VisitTab } from "../lib/visitTabs";

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);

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

// Lead filters live in the URL, so a view can be bookmarked or shared and Back works.
const leadsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/leads",
  validateSearch: (search: Record<string, unknown>): { view?: LeadView; q?: string; project?: string; stage?: string } => ({
    view: isLeadView(search.view) ? search.view : undefined,
    q: text(search.q),
    project: text(search.project),
    stage: text(search.stage),
  }),
  component: LeadsPage,
});
const leadRoute = createRoute({ getParentRoute: () => appRoute, path: "/leads/$leadId", component: LeadPage });
const visitsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/visits",
  validateSearch: (search: Record<string, unknown>): { when?: VisitTab; mine?: true } => ({
    when: isVisitTab(search.when) ? search.when : undefined,
    mine: search.mine === true || search.mine === "true" ? true : undefined,
  }),
  component: VisitsPage,
});
const projectsRoute = createRoute({ getParentRoute: () => appRoute, path: "/projects", component: ProjectsPage });
const membersRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/members", component: MembersPage });
const workspaceRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/workspace", component: WorkspaceSettingsPage });
const distributionRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/distribution", component: DistributionPage });
const availabilityRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/availability", component: AvailabilityPage });
const securityRoute = createRoute({ getParentRoute: () => appRoute, path: "/settings/security", component: SecurityPage });

const routeTree = rootRoute.addChildren([
  loginRoute,
  appRoute.addChildren([homeRoute, leadsRoute, leadRoute, visitsRoute, projectsRoute, membersRoute, workspaceRoute, distributionRoute, availabilityRoute, securityRoute]),
]);

export const router = createRouter({ routeTree, defaultNotFoundComponent: NotFound });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

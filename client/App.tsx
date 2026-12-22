import { DirectionProvider } from "@base-ui/react/direction-provider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from "react-router";
import { DemoBadge } from "./features/demo/DemoBadge";
import { LaunchIntro } from "./features/launch/LaunchIntro";
import { Spinner, ToastProvider, TooltipProvider } from "./components";
import { AuthProvider, RequireAuth } from "./lib/auth";
import { DIRECTION, SHOW_DEMOS } from "./lib/config";
import { RequireMobile } from "./lib/RequireMobile";
import { Layout, MapLayout } from "./pages/Layout";

// One line per page. Each page is downloaded the first time someone visits
// it, so adding pages never slows down the rest of the app.
const HomePage = lazy(() => import("./pages/home/HomePage"));
// The GreenPath screens, in the order of the flow. See docs/00-product.markdown.
const RouteChoicePage = lazy(() => import("./pages/route/RouteChoicePage"));
const NavigatePage = lazy(() => import("./pages/navigate/NavigatePage"));
const ReportPage = lazy(() => import("./pages/navigate/ReportPage"));
const StopPage = lazy(() => import("./pages/navigate/StopPage"));
const CapturePage = lazy(() => import("./pages/navigate/CapturePage"));
const MatchPage = lazy(() => import("./pages/navigate/MatchPage"));
const CheckingPage = lazy(() => import("./pages/navigate/CheckingPage"));
const ContributePage = lazy(() => import("./pages/contribute/ContributePage"));
const SummaryPage = lazy(() => import("./pages/summary/SummaryPage"));
const CollectionPage = lazy(() => import("./pages/collection/CollectionPage"));
const SpeciesPage = lazy(() => import("./pages/collection/SpeciesPage"));
const LeaderboardPage = lazy(
  () => import("./pages/leaderboard/LeaderboardPage"),
);
const ReviewPage = lazy(() => import("./pages/review/ReviewPage"));
const TreeStoriesPage = lazy(() => import("./pages/stories/TreeStoriesPage"));
const SettingsPage = lazy(() => import("./pages/settings/SettingsPage"));
const SignInPage = lazy(() => import("./pages/signin/SignInPage"));
const AuthCallbackPage = lazy(() => import("./pages/auth/AuthCallbackPage"));
const EventsPage = lazy(() => import("./pages/events/EventsPage"));
const EventNewPage = lazy(() => import("./pages/events/EventNewPage"));
const EventDetailPage = lazy(() => import("./pages/events/EventDetailPage"));
const EventEditPage = lazy(() => import("./pages/events/EventEditPage"));
const DesignPage = lazy(() => import("./pages/design/DesignPage"));
const ComponentsPage = lazy(() => import("./pages/components/ComponentsPage"));
const DemosPage = lazy(() => import("./pages/demos/DemosPage"));
const BlankDemoPage = lazy(() => import("./pages/demos/BlankDemoPage"));
const ElementsDemoPage = lazy(() => import("./pages/demos/ElementsDemoPage"));
const VizDemoPage = lazy(() => import("./pages/demos/VizDemoPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

/**
 * The screens of the walk, fetched while the app sits idle after opening,
 * so going from one to the next does not stop on a spinner. The same
 * imports as above: each file is still downloaded once.
 */
const WALK_SCREENS = [
  () => import("./pages/home/HomePage"),
  () => import("./pages/route/RouteChoicePage"),
  () => import("./pages/navigate/NavigatePage"),
  () => import("./pages/navigate/StopPage"),
  () => import("./pages/navigate/ReportPage"),
  () => import("./pages/summary/SummaryPage"),
  () => import("./pages/collection/CollectionPage"),
  () => import("./pages/leaderboard/LeaderboardPage"),
  () => import("./pages/settings/SettingsPage"),
  () => import("./pages/signin/SignInPage"),
];

function usePreloadScreens() {
  useEffect(() => {
    const load = () => {
      for (const screen of WALK_SCREENS) void screen().catch(() => {});
    };
    // Safari has no requestIdleCallback: a few seconds after opening, then.
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(load, { timeout: 5000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(load, 3000);
    return () => clearTimeout(id);
  }, []);
}

// Holds the data fetched from the server, so two pages asking for the same
// thing only cause one request. See client/features/events/ for how it's used.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Don't refetch everything the moment the user clicks back into the tab.
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

/**
 * The top of the browser app.
 *
 * The providers wrap everything, then the router picks a page based on the URL.
 * To add a page: make a file in client/pages/<section>/ that does
 * `export default function MyPage()`, add a lazy() line at the top of this
 * file, then a <Route> below. Put it inside <RequireAuth> if you have to be
 * logged in to see it.
 */
export function App() {
  usePreloadScreens();
  return (
    <QueryClientProvider client={queryClient}>
      <DirectionProvider direction={DIRECTION}>
        <TooltipProvider>
          <ToastProvider>
            <DemoBadge />
            {/* The yellow opening with the logo, once per page load. */}
            <LaunchIntro />
            <BrowserRouter>
              <AuthProvider>
                {/* Shows a spinner while a page downloads. Pages inside
                <Layout> or <MapLayout> get their own. */}
                <Suspense
                  fallback={
                    <main>
                      <Spinner />
                    </main>
                  }
                >
                  <Routes>
                    <Route
                      path="/auth/callback"
                      element={<AuthCallbackPage />}
                    />
                    {/* The phone app's emailed link (shared/app.ts). On a
                    phone with the app it opens the app; anywhere else it
                    finishes signing in here, as /auth/callback does. */}
                    <Route path="/auth/app" element={<AuthCallbackPage />} />

                    {/* The GreenPath screens: the map fills the screen, and
                    each screen is a panel (desktop) or sheet (phone) over
                    it. See client/features/map/MapScreen.tsx. */}
                    <Route element={<MapLayout />}>
                      <Route path="/" element={<HomePage />} />
                      <Route path="/signin" element={<SignInPage />} />
                      <Route path="/settings" element={<SettingsPage />} />
                      <Route path="/walk" element={<HomePage />} />
                      <Route path="/route" element={<RouteChoicePage />} />
                      <Route path="/summary" element={<SummaryPage />} />

                      {/* Turn-by-turn, on phones and computers alike: it
                      follows the person's location wherever it comes from. */}
                      <Route path="/navigate" element={<NavigatePage />} />

                      {/* Reporting and checking trees: phones only, for the
                      camera and a precise location. See client/lib/device.ts. */}
                      <Route element={<RequireMobile />}>
                        <Route
                          path="/navigate/report"
                          element={<ReportPage />}
                        />
                        <Route path="/navigate/stop" element={<StopPage />} />
                        <Route
                          path="/navigate/capture"
                          element={<CapturePage />}
                        />
                        <Route
                          path="/navigate/checking"
                          element={<CheckingPage />}
                        />
                        <Route path="/navigate/match" element={<MatchPage />} />
                        {/* Report a tree: the live camera, geotagged. */}
                        <Route
                          path="/contribute"
                          element={<ContributePage />}
                        />
                      </Route>

                      {/* The garden's old address, for links and bookmarks
                      made before it moved. */}
                      <Route
                        path="/collection/:species?"
                        element={<OldGardenAddress />}
                      />

                      <Route element={<RequireAuth />}>
                        <Route path="/garden" element={<CollectionPage />} />
                        <Route
                          path="/garden/:species"
                          element={<SpeciesPage />}
                        />
                        <Route
                          path="/leaderboard"
                          element={<LeaderboardPage />}
                        />
                        {/* Tree reports, for reviewers; the page says if not. */}
                        <Route path="/review" element={<ReviewPage />} />
                        {/* Short notes about a tree, from its card on the map. */}
                        <Route
                          path="/tree/:id/stories"
                          element={<TreeStoriesPage />}
                        />
                      </Route>

                      <Route path="*" element={<NotFoundPage />} />
                    </Route>

                    {/* The starter kit's own pages get the header and footer
                    from client/pages/Layout.tsx. */}
                    <Route element={<Layout />}>
                      <Route path="/design" element={<DesignPage />} />

                      {/* Everything in here needs a login. */}
                      <Route element={<RequireAuth />}>
                        <Route path="/events" element={<EventsPage />} />
                        <Route path="/events/new" element={<EventNewPage />} />
                        <Route
                          path="/events/:id"
                          element={<EventDetailPage />}
                        />
                        <Route
                          path="/events/:id/edit"
                          element={<EventEditPage />}
                        />
                      </Route>

                      {/* The component gallery and the demos. Set
                      VITE_SHOW_DEMOS=false in .env to hide them before
                      handing the app over. */}
                      {SHOW_DEMOS ? (
                        <>
                          <Route
                            path="/components"
                            element={<ComponentsPage />}
                          />
                          <Route path="/demos" element={<DemosPage />} />
                          <Route
                            path="/demos/blank"
                            element={<BlankDemoPage />}
                          />
                          <Route
                            path="/demos/elements"
                            element={<ElementsDemoPage />}
                          />
                          <Route path="/demos/viz" element={<VizDemoPage />} />
                        </>
                      ) : null}
                    </Route>
                  </Routes>
                </Suspense>
              </AuthProvider>
            </BrowserRouter>
          </ToastProvider>
        </TooltipProvider>
      </DirectionProvider>
    </QueryClientProvider>
  );
}

/**
 * /collection and /collection/:species, where the garden was before it
 * became /garden: on to the same page there, with the query and hash.
 */
function OldGardenAddress() {
  const { species } = useParams();
  const { search, hash } = useLocation();
  const path = species ? `/garden/${encodeURIComponent(species)}` : "/garden";
  return <Navigate to={`${path}${search}${hash}`} replace />;
}

import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/ui/theme-provider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { MAIN_PROFILE, type Profile } from "./site/profile";
import NotFound from "./pages/NotFound";

// Split so no version of the site pays for another's code.
const PROFILES: Record<Profile, { Page: LazyExoticComponent<ComponentType>; ground: string }> = {
  1: { Page: lazy(() => import("./signal/SignalHome")), ground: "#08080b" },
  2: { Page: lazy(() => import("./blueprint/BlueprintHome")), ground: "#1546c8" },
  3: { Page: lazy(() => import("./frontpage/FrontPageHome")), ground: "#ffffff" },
  4: { Page: lazy(() => import("./awake/AwakeHome")), ground: "#08080b" },
};
const ClassicPortfolio = lazy(() => import("./pages/Index"));
const Main = PROFILES[MAIN_PROFILE];

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    {/* The site sets its own colours per section and is dark-only by default.
        Forcing it keeps token-driven chrome (header, footer, toasts) in step
        instead of rendering light over permanently dark content. */}
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      forcedTheme="dark"
      disableTransitionOnChange
    >
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Suspense fallback={<div className="min-h-screen" style={{ background: Main.ground }} />}>
            <Routes>
              {/* Choose which profile "/" shows in src/site/profile.ts. */}
              <Route path="/" element={<Main.Page />} />
              {Object.entries(PROFILES).map(([number, { Page }]) => (
                <Route key={number} path={`/profile-${number}`} element={<Page />} />
              ))}
              <Route path="/v1" element={<ClassicPortfolio />} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;

import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Redirect, Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";

// Other routes load on demand so the homepage bundle does not carry the Signal Check
// checkout code (Stripe.js preloads itself as soon as it is imported, ~1.3 MB).
const NotFound = lazy(() => import("@/pages/NotFound"));
const SignalCheck = lazy(() => import("./pages/SignalCheck"));
const SignalCheckFull = lazy(() => import("./pages/SignalCheckFull"));
const SignalCheckFullConfirmation = lazy(() => import("./pages/SignalCheckFullConfirmation"));
const Privacy = lazy(() => import("./pages/Privacy"));
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const Terms = lazy(() => import("./pages/Terms"));
const Refund = lazy(() => import("./pages/Refund"));
const FounderBrief = lazy(() => import("./pages/FounderBrief"));
const PatchPilotResource = lazy(() => import("./pages/PatchPilotResource"));


function Router() {
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      {/* Retired Nov 2026: old agency catalog and funnels. Old links land on a live page. */}
      <Route path={"/pricing"}>
        <Redirect to="/" replace />
      </Route>
      <Route path={"/services"}>
        <Redirect to="/" replace />
      </Route>
      <Route path={"/ecommerce"}>
        <Redirect to="/signal-check" replace />
      </Route>
      <Route path={"/coaches"}>
        <Redirect to="/signal-check" replace />
      </Route>
      <Route path={"/audit"}>
        <Redirect to="/signal-check" replace />
      </Route>
      <Route path={"/signal-check/full/confirmation"} component={SignalCheckFullConfirmation} />
      <Route path={"/signal-check/full"} component={SignalCheckFull} />
      <Route path={"/signal-check"} component={SignalCheck} />
      <Route path={"/founder-brief"} component={FounderBrief} />
      <Route path={"/patchpilot"} component={PatchPilotResource} />
      <Route path={"/about"} component={About} />
      <Route path={"/contact"} component={Contact} />
      <Route path={"/privacy"} component={Privacy} />
      <Route path={"/terms"} component={Terms} />
      <Route path={"/refund"} component={Refund} />
      <Route path={"/404"} component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="light"
      >
        <TooltipProvider>
          <Toaster />
          <Suspense fallback={<div style={{ minHeight: "100vh" }} aria-busy="true" />}>
            <Router />
          </Suspense>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;

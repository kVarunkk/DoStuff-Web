import { CSPProvider } from "@base-ui/react/csp-provider"
import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useState } from "react"
import { createBrowserRouter, Navigate, RouterProvider, type RouteObject } from "react-router"
import { Crashed, Shell, SignInAgain } from "@/components/shell"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ApiError } from "@/lib/api"
import { AuthProblem } from "@/lib/auth"
import { retry } from "@/lib/queries"
import { AgentPage } from "@/pages/settings/agent"
import { KeysPage } from "@/pages/settings/keys"
import { SettingsLayout } from "@/pages/settings/layout"
import { McpPage } from "@/pages/settings/mcp"
import { SecretsPage } from "@/pages/settings/secrets"
import { TokensPage } from "@/pages/settings/tokens"
import { MemoryPage } from "@/pages/memory"
import { NewSessionPage } from "@/pages/new-session"
import { NotFound } from "@/pages/not-found"
import { ReposPage } from "@/pages/repos"
import { SessionPage } from "@/pages/session"
import { SessionsPage } from "@/pages/sessions"
import { SetupPage } from "@/pages/setup"
import { SignedOutPage } from "@/pages/signed-out"

export const routes: RouteObject[] = [
  { path: "/signed-out", element: <SignedOutPage />, errorElement: <Crashed /> },
  {
    element: <Shell />,
    errorElement: <Crashed />,
    children: [
      { path: "/", element: <SessionsPage /> },
      { path: "/sessions/new", element: <NewSessionPage /> },
      { path: "/sessions/:id", element: <SessionPage /> },
      { path: "/setup", element: <SetupPage /> },
      { path: "/repos", element: <ReposPage /> },
      { path: "/memory", element: <MemoryPage /> },
      {
        path: "/settings", element: <SettingsLayout />, children: [
          { index: true, element: <Navigate to="/settings/keys" replace /> },
          { path: "keys", element: <KeysPage /> },
          { path: "agent", element: <AgentPage /> },
          { path: "tokens", element: <TokensPage /> },
          { path: "secrets", element: <SecretsPage /> },
          { path: "mcp", element: <McpPage /> },
        ],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]

export function App({ router }: { router?: ReturnType<typeof createBrowserRouter> }) {
  const [authProblem, setAuthProblem] = useState("")
  const [pages] = useState(() => router ?? createBrowserRouter(routes))
  const [client] = useState(() => new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        // the page's own check decides between sign-in and a screen (components/shell.tsx)
        if (query.queryKey[0] !== "check" && error instanceof ApiError && error.needsSignIn) setAuthProblem(error.code)
      },
    }),
    defaultOptions: { queries: { retry, staleTime: 5000 } },
  }))
  return (
    <AuthProblem value={setAuthProblem}>
      <QueryClientProvider client={client}>
        <CSPProvider disableStyleElements>
        <TooltipProvider delay={400}>
        <div className="isolate flex h-dvh flex-col">
        {authProblem && <SignInAgain code={authProblem} />}
        <div className="min-h-0 flex-1"><RouterProvider router={pages} /></div>
        </div>
        </TooltipProvider>
        </CSPProvider>
      </QueryClientProvider>
    </AuthProblem>
  )
}

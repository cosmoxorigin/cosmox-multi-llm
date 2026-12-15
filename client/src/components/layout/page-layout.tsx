import { useState } from 'react'
import { useLocation, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { PanelLeftOpen, Copy, Check, ShieldCheck, Sun, Moon } from 'lucide-react'
import { Sidebar } from './sidebar'
import { MobileNav } from './mobile-nav'
import { useChatHistory } from '@/lib/chat-history-context'
import { apiFetch } from '@/lib/api'
import { getGatewayBaseUrl } from '@/lib/platforms'
import { useTheme } from '@/lib/theme'

const ROUTE_NAMES: Record<string, string> = {
  '/playground': 'Chat',
  '/keys': 'API keys',
  '/fallback': 'Model routing',
  '/analytics': 'Usage',
  '/studio': 'Studio',
  '/docs': 'Documentation',
  '/logs': 'Request logs',
  '/settings': 'Gateway settings',
}

export function PageLayout({ children }: { children: React.ReactNode }) {
  const { sidebarCollapsed, toggleSidebar } = useChatHistory()
  const { theme, toggle: toggleTheme } = useTheme()
  const location = useLocation()
  const [copiedEndpoint, setCopiedEndpoint] = useState(false)

  const endpointUrl = getGatewayBaseUrl()
  const isFixedWorkspace = location.pathname === '/playground'

  const { data: healthData } = useQuery<{
    status?: string
    version?: string
    dbSize?: string
    platforms?: Array<{ platform: string; totalKeys: number; healthyKeys: number }>
  }>({
    queryKey: ['health-topbar'],
    queryFn: () => apiFetch('/api/health'),
    refetchInterval: 20000,
  })

  const configuredProviders = healthData?.platforms?.filter((p) => p.totalKeys > 0).length ?? 0

  const copyEndpoint = () => {
    navigator.clipboard.writeText(endpointUrl)
    setCopiedEndpoint(true)
    setTimeout(() => setCopiedEndpoint(false), 2000)
  }

  const currentTitle = ROUTE_NAMES[location.pathname] || 'Gateway'

  return (
    <div
      className={`workspace bg-slate-50 text-slate-800 relative overflow-x-clip flex flex-col lg:flex-row antialiased ${
        isFixedWorkspace ? 'h-dvh overflow-y-hidden' : 'min-h-dvh'
      }`}
    >
      {/* Desktop Sidebar at lg+ (1024px+); Mobile/Tablet Drawer below lg */}
      <Sidebar />
      <MobileNav
        currentTitle={currentTitle}
        endpointUrl={endpointUrl}
        configuredProviders={configuredProviders}
        dbSize={healthData?.dbSize}
      />

      {/* Main Content Area */}
      <main
        className={`flex-1 min-w-0 relative z-10 flex flex-col transition-all duration-300 ease-out ${
          isFixedWorkspace ? 'min-h-0 overflow-hidden' : ''
        } ${sidebarCollapsed ? 'lg:ml-0' : 'lg:ml-[272px]'}`}
      >
        {/* Desktop Top Control & Status Strip (lg+) */}
        {!isFixedWorkspace && <header className="gateway-bar hidden lg:flex sticky top-0 z-20 backdrop-blur-md bg-white/80 border-b border-indigo-500/[0.07] px-5 xl:px-7 py-2 items-center justify-between gap-4 select-none shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {sidebarCollapsed && (
              <button
                onClick={toggleSidebar}
                className="p-1.5 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 text-slate-500 hover:text-slate-800 rounded-lg shadow-xs transition-all cursor-pointer active:scale-95 flex items-center justify-center mr-1"
                title="Expand Navigation Sidebar"
                aria-label="Expand Navigation Sidebar"
              >
                <PanelLeftOpen className="size-4 text-indigo-600" />
              </button>
            )}

            <div className="flex items-center gap-2 text-xs font-semibold truncate">
              <span className="text-slate-400">Cosmox Multi LLM</span>
              <span className="text-slate-300">/</span>
              <span className="text-slate-800 font-bold bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-800 bg-clip-text text-transparent truncate">
                {currentTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200/90 shadow-xs text-xs">
              <span className="relative flex size-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full size-2 bg-emerald-500" />
              </span>
              <span
                className="text-[11px] font-mono font-medium text-slate-600 truncate max-w-[200px] xl:max-w-[260px]"
                title={endpointUrl}
              >
                {endpointUrl}
              </span>
              <button
                onClick={copyEndpoint}
                className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                title="Copy Gateway Endpoint URL"
                aria-label="Copy Gateway Endpoint URL"
              >
                {copiedEndpoint ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
              </button>
            </div>

            <Link
              to="/keys"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50/80 hover:bg-indigo-100/70 border border-indigo-500/15 text-indigo-700 text-[11px] font-bold transition-all shadow-xs whitespace-nowrap"
              title="View and configure connected AI providers"
            >
              <ShieldCheck className="size-3.5 text-indigo-600 shrink-0" />
              <span>
                {configuredProviders} provider{configuredProviders === 1 ? '' : 's'} configured
              </span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-600 hover:text-slate-900 shadow-xs transition-all cursor-pointer"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun className="size-3.5 text-amber-400" /> : <Moon className="size-3.5" />}
            </button>
          </div>
        </header>}

        {/* Content container */}
        <div
          className={`surface flex-1 w-full min-w-0 max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 flex flex-col ${
            isFixedWorkspace ? 'min-h-0 py-2.5 sm:py-3.5 lg:py-4 overflow-hidden' : 'py-3 sm:py-4 lg:py-5'
          }`}
        >
          {children}
        </div>
      </main>
    </div>
  )
}

export default PageLayout

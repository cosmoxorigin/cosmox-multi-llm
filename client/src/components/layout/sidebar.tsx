import { NavLink, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Terminal,
  Key,
  Shuffle,
  BarChart3,
  Activity,
  Plus,
  MessageSquare,
  Trash2,
  PanelLeftClose,
  Database,
  type LucideIcon,
} from 'lucide-react'
import { useChatHistory } from '@/lib/chat-history-context'
import { groupThreadsByDate } from '@/lib/chat-utils'
import { apiFetch } from '@/lib/api'

export function Sidebar() {
  const {
    threads,
    activeThreadId,
    sidebarCollapsed,
    toggleSidebar,
    selectThread,
    newChat,
    deleteThread,
  } = useChatHistory()

  const location = useLocation()

  const { data: healthData } = useQuery<{ dbSize?: string }>({
    queryKey: ['health'],
    queryFn: () => apiFetch('/api/health'),
    refetchInterval: 15000,
  })

  const grouped = groupThreadsByDate(threads)
  const hasHistory = threads.length > 0

  return (
    <aside
      className={`w-[244px] h-dvh fixed top-0 hidden lg:flex flex-col bg-white/90 backdrop-blur-md border-r border-indigo-500/10 shadow-[2px_0_40px_rgba(99,102,241,0.015)] z-30 transition-all duration-300 ease-out select-none ${
        sidebarCollapsed ? 'left-[-244px] opacity-0 pointer-events-none' : 'left-0'
      }`}
    >
      {/* Brand Header with Sparkle & Collapse Trigger */}
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between shrink-0 select-none">
        <div className="flex items-center gap-2.5">
          <div className="relative size-7 flex items-center justify-center bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 rounded-lg shadow-sm">
            <svg className="size-4 text-white" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2L14.85 9.15L22 12L14.85 14.85L12 22L9.15 14.85L2 12L9.15 9.15L12 2Z" />
            </svg>
            <span className="absolute -inset-1 bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 rounded-lg blur-md opacity-25 animate-pulse" />
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold tracking-tight text-sm text-slate-800 font-sans">Cosmox</span>
            <span className="text-[8.5px] text-slate-400 font-bold tracking-widest uppercase -mt-0.5 font-sans">
              Multi-LLM Hub
            </span>
          </div>
        </div>

        <button
          onClick={toggleSidebar}
          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all cursor-pointer"
          title="Collapse Sidebar"
          aria-label="Collapse Sidebar"
        >
          <PanelLeftClose className="size-4" />
        </button>
      </div>

      {/* Main Body: New Chat & Chat History Threads List */}
      <div className="flex-1 min-h-0 flex flex-col p-3 space-y-2.5">
        <button
          onClick={newChat}
          className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 via-purple-600 to-violet-600 hover:from-indigo-500 hover:via-purple-500 hover:to-violet-500 hover:shadow-md active:scale-95 transition-all text-white text-xs font-bold px-3.5 py-2 rounded-xl shadow-sm shadow-indigo-500/10 cursor-pointer shrink-0 h-[36px]"
        >
          <Plus className="size-4" />
          <span>New Chat</span>
        </button>

        <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2.5 custom-scrollbar select-none">
          {!hasHistory ? (
            <div className="text-center py-6 text-[11px] font-semibold text-slate-400 leading-relaxed px-2.5 bg-slate-50/50 border border-dashed border-slate-200/80 rounded-xl">
              No conversations yet.
              <br />
              Initiate a query to save logs.
            </div>
          ) : (
            Object.keys(grouped).map((groupName) => {
              const list = grouped[groupName]
              if (list.length === 0) return null

              return (
                <div key={groupName} className="space-y-0.5">
                  <h4 className="text-[9px] font-bold uppercase tracking-wider text-slate-400 px-2 py-0.5">
                    {groupName}
                  </h4>

                  {list.map((thread) => {
                    const isActive = thread.id === activeThreadId
                    const isPlaygroundActive = location.pathname === '/playground'

                    return (
                      <div
                        key={thread.id}
                        onClick={() => selectThread(thread.id)}
                        className={`group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl cursor-pointer transition-all border relative overflow-hidden ${
                          isActive && isPlaygroundActive
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-500/15 shadow-xs font-semibold pl-3.5'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 border-transparent'
                        }`}
                      >
                        {isActive && isPlaygroundActive && (
                          <div className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-indigo-500" />
                        )}
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <MessageSquare
                            className={`size-3.5 shrink-0 ${
                              isActive && isPlaygroundActive ? 'text-indigo-500' : 'text-slate-400 group-hover:text-slate-500'
                            }`}
                          />
                          <span className="text-xs truncate font-medium" title={thread.title}>
                            {thread.title}
                          </span>
                        </div>

                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteThread(thread.id)
                          }}
                          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1 hover:bg-slate-200 hover:text-rose-600 rounded-lg transition-all shrink-0 cursor-pointer"
                          title="Delete Chat"
                          aria-label={`Delete ${thread.title}`}
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* Bottom Unified Navigation Deck */}
      <div className="p-3 border-t border-slate-100 bg-slate-50/30 space-y-2 shrink-0 select-none">
        <nav className="space-y-0.5">
          <SidebarNavItem to="/playground" icon={Terminal} activeColor="text-indigo-600">
            AI Playground
          </SidebarNavItem>
          <SidebarNavItem to="/keys" icon={Key} activeColor="text-purple-600">
            API Keys Vault
          </SidebarNavItem>
          <SidebarNavItem to="/fallback" icon={Shuffle} activeColor="text-emerald-600">
            Failover Router
          </SidebarNavItem>
          <SidebarNavItem to="/analytics" icon={BarChart3} activeColor="text-pink-600">
            Metrics & Insights
          </SidebarNavItem>
          <SidebarNavItem to="/logs" icon={Activity} activeColor="text-amber-600">
            Live Debugger
          </SidebarNavItem>
        </nav>

        {/* Compact Combined Status Bar */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-100 bg-white/85 shadow-xs relative overflow-hidden pl-3.5 select-none">
          <div className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-emerald-500" />
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex size-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span className="text-[10px] font-bold text-slate-600 tracking-wide uppercase truncate">
              Operational
            </span>
          </div>
          <span
            className="flex items-center gap-1 bg-indigo-50 border border-indigo-500/15 text-indigo-700 px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold shrink-0"
            title="Database Storage Footprint"
          >
            <Database className="size-2.5 text-indigo-500" />
            {healthData?.dbSize || '...'}
          </span>
        </div>
      </div>
    </aside>
  )
}

function SidebarNavItem({
  to,
  children,
  icon: Icon,
  activeColor = 'text-indigo-600',
}: {
  to: string
  children: React.ReactNode
  icon: LucideIcon
  activeColor?: string
}) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `group flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border cursor-pointer relative overflow-hidden ${
          isActive
            ? 'bg-indigo-50/90 text-indigo-700 border-indigo-500/15 shadow-xs pl-3.5'
            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100/60 border-transparent'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <div className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-indigo-500" />
          )}
          <Icon
            className={`size-3.5 shrink-0 transition-colors ${
              isActive ? activeColor : 'text-slate-400 group-hover:text-slate-600'
            }`}
          />
          <span>{children}</span>
        </>
      )}
    </NavLink>
  )
}

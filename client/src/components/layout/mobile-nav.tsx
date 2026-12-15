import { UpdateIcon } from './update-icon'
import { TokenUsage } from './token-usage'
import { useState, useEffect } from 'react'
import { NavLink, useLocation, Link } from 'react-router-dom'
import {
  Menu,
  X,
  Terminal,
  Key,
  Shuffle,
  BarChart3,
  Layers,
  BookOpen,
  Activity,
  Plus,
  MessageSquare,
  Trash2,
  ShieldCheck,
  Copy,
  Check,
  Database,
  Settings,
  Sun,
  Moon,
  type LucideIcon,
} from 'lucide-react'
import { useChatHistory } from '@/lib/chat-history-context'
import { groupThreadsByDate } from '@/lib/chat-utils'
import { useTheme } from '@/lib/theme'

interface MobileNavProps {
  currentTitle: string
  endpointUrl: string
  configuredProviders: number
  dbSize?: string
}

export function MobileNav({
  currentTitle,
  endpointUrl,
  configuredProviders,
  dbSize,
}: MobileNavProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const { theme, toggle: toggleTheme } = useTheme()
  const location = useLocation()

  const {
    threads,
    activeThreadId,
    selectThread,
    newChat,
    deleteThread,
  } = useChatHistory()

  // Prevent background scrolling when drawer is open and support Escape close
  useEffect(() => {
    if (!isOpen) return
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen])

  const copyEndpoint = () => {
    navigator.clipboard.writeText(endpointUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const grouped = groupThreadsByDate(threads)
  const hasHistory = threads.length > 0

  return (
    <div className="lg:hidden select-none shrink-0">
      {/* Unified Mobile & Tablet Sticky Topbar (< 1024px) */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-indigo-500/10 px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src={import.meta.env.BASE_URL + "orbit.svg"} width="34" alt="" />
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-extrabold text-sm tracking-tight text-slate-800 shrink-0">Cosmox Multi LLM</span>
            <span className="hidden sm:inline text-slate-300 text-xs">/</span>
            <span className="hidden sm:inline text-xs font-bold text-indigo-700 truncate">{currentTitle}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-all cursor-pointer"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun className="size-4 text-amber-400" /> : <Moon className="size-4" />}
          </button>
          <Link
            to="/keys"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-500/15 text-indigo-700 text-[10px] font-bold"
            title="Active Providers"
          >
            <ShieldCheck className="size-3 text-indigo-600" />
            <span>{configuredProviders}</span>
          </Link>
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-all focus:outline-none cursor-pointer active:scale-95"
            aria-label="Toggle Navigation Menu"
            aria-expanded={isOpen}
          >
            {isOpen ? <X className="size-4.5" /> : <Menu className="size-4.5" />}
          </button>
        </div>
      </header>

      {/* Backdrop */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 bg-slate-900/25 backdrop-blur-xs z-40 transition-opacity duration-300"
        />
      )}

      {/* Slide-out Drawer Panel */}
      <div
        inert={!isOpen}
        className={`fixed top-0 left-0 bottom-0 w-[85vw] max-w-[320px] overflow-y-auto bg-white border-r border-slate-100 z-50 p-5 flex flex-col transition-transform duration-300 ease-out ${
          isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full shadow-none invisible'
        }`}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <img src={import.meta.env.BASE_URL + "orbit.svg"} width="34" alt="" />
            <div className="flex flex-col">
              <span className="font-extrabold text-sm text-slate-800">Cosmox Multi LLM</span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Workspace</span>
            </div>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-all cursor-pointer"
            aria-label="Close Navigation Menu"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Action: New Chat */}
        <button
          onClick={() => {
            newChat()
            setIsOpen(false)
          }}
          className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-bold px-4 py-3 rounded-xl shadow-xs transition-all active:scale-[0.98] mb-4 shrink-0 cursor-pointer"
        >
          <Plus className="size-4" />
          <span>New Chat</span>
        </button>

        {/* Middle Scrollable Section: Chronological Chat History */}
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-4 custom-scrollbar mb-4">
          {!hasHistory ? (
            <div className="text-center py-8 text-xs font-semibold text-slate-400 leading-relaxed px-2 bg-slate-50/60 border border-dashed border-slate-200 rounded-2xl">
              No conversations yet.
              <br />
              Start chatting to save logs.
            </div>
          ) : (
            Object.keys(grouped).map((groupName) => {
              const list = grouped[groupName]
              if (list.length === 0) return null

              return (
                <div key={groupName} className="space-y-1">
                  <h4 className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 px-2 py-0.5 select-none">
                    {groupName}
                  </h4>

                  {list.map((thread) => {
                    const isActive = thread.id === activeThreadId
                    const isPlaygroundActive = location.pathname === '/playground'

                    return (
                      <div
                        key={thread.id}
                        onClick={() => {
                          selectThread(thread.id)
                          setIsOpen(false)
                        }}
                        className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition-all border ${
                          isActive && isPlaygroundActive
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-500/15 shadow-xs font-semibold'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <MessageSquare className="size-3.5 shrink-0 text-slate-400" />
                          <span className="text-xs truncate" title={thread.title}>
                            {thread.title}
                          </span>
                        </div>

                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteThread(thread.id)
                          }}
                          className="p-1.5 hover:bg-slate-200 hover:text-rose-600 rounded-lg transition-all shrink-0 cursor-pointer text-slate-400"
                          aria-label={`Delete ${thread.title}`}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )
            })
          )}
        </div>

        {/* Drawer Footer: Global Route Links + Gateway Status */}
        <div className="pt-4 border-t border-slate-100 shrink-0 space-y-3">
          <nav className="space-y-1">
            <MobileNavItem to="/playground" icon={Terminal} onClick={() => setIsOpen(false)}>
              Chat
            </MobileNavItem>
          <MobileNavItem to="/studio" icon={Layers} onClick={() => setIsOpen(false)}>
              Studio
            </MobileNavItem>
            <MobileNavItem to="/keys" icon={Key} onClick={() => setIsOpen(false)}>
              API keys
            </MobileNavItem>
            <MobileNavItem to="/fallback" icon={Shuffle} onClick={() => setIsOpen(false)}>
              Model routing
            </MobileNavItem>
            <MobileNavItem to="/analytics" icon={BarChart3} onClick={() => setIsOpen(false)}>
              Usage
            </MobileNavItem>
            <MobileNavItem to="/logs" icon={Activity} onClick={() => setIsOpen(false)}>
              Request logs
            </MobileNavItem>
          <MobileNavItem to="/settings" icon={Settings} onClick={() => setIsOpen(false)}>
              Gateway settings
            </MobileNavItem>
          <MobileNavItem to="/docs" icon={BookOpen} onClick={() => setIsOpen(false)}>
              Documentation
            </MobileNavItem>
          </nav>

          <TokenUsage onNavigate={() => setIsOpen(false)} />
          {/* Gateway Endpoint + DB Size */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-100 rounded-xl">
              <div className="flex items-center gap-2 min-w-0">
                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span className="text-[10px] font-mono text-slate-600 truncate">{endpointUrl}</span>
              </div>

          <UpdateIcon />
              <button
                onClick={copyEndpoint}
                className="p-1 rounded-md text-slate-400 hover:text-indigo-600 cursor-pointer shrink-0"
                aria-label="Copy Gateway Endpoint"
              >
                {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
              </button>
            </div>
            {dbSize && (
              <div className="flex items-center justify-between px-3 py-1.5 bg-slate-50 border border-slate-100 rounded-xl text-[10px] font-bold text-slate-500">
                <span className="flex items-center gap-1.5 uppercase tracking-wider">
                  <Database className="size-3 text-indigo-500" />
                  Storage
                </span>
                <span className="font-mono text-indigo-700">{dbSize}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function MobileNavItem({
  to,
  children,
  icon: Icon,
  onClick,
}: {
  to: string
  children: React.ReactNode
  icon: LucideIcon
  onClick: () => void
}) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition-all border ${
          isActive
            ? 'bg-indigo-50 text-indigo-700 border-indigo-500/15'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border-transparent'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={`size-4 shrink-0 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
          <span>{children}</span>
        </>
      )}
    </NavLink>
  )
}

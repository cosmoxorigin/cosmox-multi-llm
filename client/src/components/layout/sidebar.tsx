import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Activity, BarChart3, BookOpen, ChevronDown, Ellipsis, KeyRound, Layers,
  MessageSquare, Moon, PanelLeftClose, Search, Settings, Shuffle, SquarePen, Sun, Trash2, X,
} from 'lucide-react'
import { useChatHistory } from '@/lib/chat-history-context'
import { apiFetch } from '@/lib/api'
import { useTheme } from '@/lib/theme'
import { UpdateIcon } from './update-icon'
import { TokenUsage } from './token-usage'

const links = [
  ['/studio', 'Studio', Layers],
  ['/keys', 'API keys', KeyRound],
  ['/fallback', 'Model routing', Shuffle],
  ['/analytics', 'Usage', BarChart3],
  ['/logs', 'Request logs', Activity],
  ['/settings', 'Gateway settings', Settings],
  ['/docs', 'Documentation', BookOpen],
] as const

export function Sidebar() {
  const { threads, activeThreadId, sidebarCollapsed, toggleSidebar, selectThread, newChat, deleteThread } = useChatHistory()
  const { theme, toggle: toggleTheme } = useTheme()
  const { pathname } = useLocation()
  const [search, setSearch] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [menu, setMenu] = useState<string | null>(null)
  const [history, setHistory] = useState(true)
  const health = useQuery<{ dbSize?: string }>({
    queryKey: ['health'], queryFn: () => apiFetch('/api/health'), refetchInterval: 15000,
  })
  const term = search?.trim().toLowerCase()
  const results = term ? threads.filter(t => t.title.toLowerCase().includes(term) ||
    t.messages.some(({content}) => typeof content === 'string'
      ? content.toLowerCase().includes(term)
      : content.some(part => part.type === 'text' && part.text.toLowerCase().includes(term)))) : threads
  const openSearch = () => { setSearch(''); setHistory(true); setMenu(null) }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && window.matchMedia('(min-width:1024px)').matches) {
        e.preventDefault()
        if (sidebarCollapsed) toggleSidebar()
        openSearch()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [sidebarCollapsed,toggleSidebar])

  return <aside inert={sidebarCollapsed} aria-label="Workspace" className={'rail chat-rail h-dvh fixed top-0 hidden lg:flex flex-col z-30 '+(sidebarCollapsed?'is-closed':'')}
    onKeyDown={e=>{if(e.key==='Escape'){setMenu(null);setSearch(null)}}}>
    <header>
      <img src={import.meta.env.BASE_URL+'orbit.svg'} width="29" alt=""/>
      <strong>Cosmox Multi LLM</strong>
      <button aria-label={theme==='dark'?'Switch to light mode':'Switch to dark mode'} title={theme==='dark'?'Switch to light mode':'Switch to dark mode'} onClick={toggleTheme}>
        {theme==='dark'?<Sun size={16}/>:<Moon size={16}/>}
      </button>
      <button aria-label="Collapse Sidebar" title="Collapse sidebar" onClick={toggleSidebar}><PanelLeftClose size={18}/></button>
    </header>
    <section className="rail-scroll">
      <nav aria-label="Workspace tools">
        <button onClick={()=>{setSearch(null);newChat()}}><SquarePen/>New chat</button>
        {search===null ? <button onClick={openSearch}><Search/>Search chats<kbd>Ctrl K</kbd></button> :
          <div className="rail-search"><Search/><input autoFocus type="text" aria-label="Search chats" placeholder="Search chats" value={search}
            onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&results.length){selectThread(results[0].id);setSearch(null)}}}/>
            <button aria-label="Close search" onClick={()=>setSearch(null)}><X size={15}/></button></div>}
        {search===null && <>
          {pathname!=='/playground'&&<NavLink to="/playground"><MessageSquare/>Chat</NavLink>}
          {links.map(([path,title,Icon],i)=>i<2 || expanded || pathname===path ?
            <NavLink key={path} to={path}><Icon/>{title}</NavLink>:null)}
          <button onClick={()=>setExpanded(!expanded)} aria-expanded={expanded}><Ellipsis/>{expanded?'Show less':'More tools'}</button>
        </>}
      </nav>
      <button className="rail-heading" onClick={()=>setHistory(!history)} aria-expanded={history}>
        {search===null?'Your chats':'Search results'}<ChevronDown size={14}/>
      </button>
      {history && <section aria-label="Conversations">
        {!results.length && <p>{term?'No matching chats':'No chats yet'}</p>}
        {results.map(t=><div className="rail-thread" key={t.id}
          onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setMenu(null)}}>
          <button className="rail-title" title={t.title} aria-current={activeThreadId===t.id&&pathname==='/playground'?'page':undefined}
            onClick={()=>{selectThread(t.id);setSearch(null);setMenu(null)}}>{t.title}</button>
          <button className="rail-actions" aria-label={'Options for '+t.title} aria-expanded={menu===t.id}
            onClick={()=>setMenu(menu===t.id?null:t.id)}><Ellipsis size={17}/></button>
          {menu===t.id&&<button className="rail-delete" onClick={()=>{if(window.confirm('Delete this chat?'))deleteThread(t.id);setMenu(null)}}><Trash2 size={15}/>Delete chat</button>}
        </div>)}
      </section>}
    </section>
    <footer>
      <TokenUsage/>
      <section className="rail-health"><i data-online={!!health.data&&!health.isError}/>{health.isError?'Offline':health.data?'Gateway online':'Checking…'}
        <span title="Database size">{health.data?.dbSize}</span><UpdateIcon/></section>
    </footer>
  </aside>
}

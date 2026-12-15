import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Switch } from '@/components/ui/switch'
import { GripVertical, Brain, Zap, ShieldAlert, Cpu, Wrench, Eye, Sparkles } from 'lucide-react'
import { getPlatformMeta } from '@/lib/platforms'

interface FallbackEntry {
  modelDbId: number
  priority: number
  effectivePriority: number
  penalty: number
  rateLimitHits: number
  enabled: boolean
  platform: string
  modelId: string
  displayName: string
  intelligenceRank: number
  speedRank: number
  sizeLabel: string
  rpmLimit: number | null
  rpdLimit: number | null
  monthlyTokenBudget: string
  keyCount: number
  supportsTools?: boolean
  supportsVision?: boolean
  supportsReasoning?: boolean
}

interface SortableModelRowProps {
  entry: FallbackEntry
  rank: number
  dragDisabled?: boolean
  onToggle: (modelDbId: number, enabled: boolean) => void
}

export function SortableModelRow({ entry, rank, dragDisabled = false, onToggle }: SortableModelRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: entry.modelDbId,
    disabled: dragDisabled,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  const pColor = getPlatformMeta(entry.platform)

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-center gap-2.5 sm:gap-4 px-3.5 py-3 sm:px-5 sm:py-4 bg-white/75 hover:bg-white border border-slate-200/70 rounded-2xl shadow-xs transition-all duration-200 hover:-translate-y-0.5 select-none ${
        isDragging ? 'opacity-50 scale-[0.98] border-indigo-500/30 shadow-lg bg-white z-20' : ''
      } ${entry.enabled ? 'hover:border-indigo-500/25' : 'opacity-50 hover:opacity-65 bg-slate-50/50'}`}
    >
      {/* Draggable Grip Handle */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        disabled={dragDisabled}
        className={`p-1.5 sm:p-2 rounded-xl transition-all shrink-0 touch-none ${
          dragDisabled
            ? 'text-slate-300 cursor-not-allowed'
            : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100 active:scale-95 cursor-grab active:cursor-grabbing'
        }`}
        aria-label="Drag to reorder model"
        title={dragDisabled ? 'Clear search filter to reorder priorities' : 'Drag to reorder'}
      >
        <GripVertical className="size-4" />
      </button>

      {/* Priority Rank Indicator */}
      <span className="text-xs font-mono font-bold text-indigo-600 bg-indigo-50 border border-indigo-500/10 px-1.5 sm:px-2 py-1 rounded-lg shrink-0 w-7 sm:w-8 text-center tabular-nums shadow-inner select-none">
        {rank}
      </span>

      {/* Main Details */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-xs sm:text-sm text-slate-800 truncate tracking-tight max-w-full">
            {entry.displayName}
          </span>
          <span
            className={`text-[9px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border flex items-center gap-1 shrink-0 ${pColor.bg} ${pColor.border} ${pColor.text}`}
          >
            <Cpu className="size-2.5 shrink-0" />
            <span>{entry.platform}</span>
          </span>
          {entry.penalty > 0 && (
            <span className="text-[9px] font-bold text-rose-600 bg-rose-50 border border-rose-500/15 px-2 py-0.5 rounded-full flex items-center gap-0.5 animate-pulse shrink-0">
              <ShieldAlert className="size-3" />
              <span>−{entry.penalty} Penalty</span>
            </span>
          )}
        </div>

        {/* Ratings and resource allocation tags */}
        <div className="flex gap-1.5 sm:gap-2 mt-2 text-[10px] font-bold text-slate-500 flex-wrap tabular-nums select-none">
          <span className="flex items-center gap-1 text-purple-700 bg-purple-50/70 border border-purple-500/10 px-2 py-0.5 rounded-md">
            <Brain className="size-3" />
            <span>Intel #{entry.intelligenceRank}</span>
          </span>
          <span className="flex items-center gap-1 text-indigo-700 bg-indigo-50/70 border border-indigo-500/10 px-2 py-0.5 rounded-md">
            <Zap className="size-3" />
            <span>Speed #{entry.speedRank}</span>
          </span>
          {entry.rpmLimit && (
            <span className="bg-slate-50 border border-slate-200/70 px-1.5 py-0.5 rounded-md text-slate-500 font-semibold">
              {entry.rpmLimit} rpm
            </span>
          )}
          {entry.rpdLimit && (
            <span className="bg-slate-50 border border-slate-200/70 px-1.5 py-0.5 rounded-md text-slate-500 font-semibold">
              {entry.rpdLimit} rpd
            </span>
          )}
          <span className="bg-slate-50 border border-slate-200/70 px-1.5 py-0.5 rounded-md text-slate-500 font-mono font-medium">
            {entry.monthlyTokenBudget} tok/mo
          </span>
          {entry.supportsTools !== false && (
            <span className="flex items-center gap-1 bg-sky-50 border border-sky-500/15 px-1.5 py-0.5 rounded-md text-sky-700 font-semibold">
              <Wrench className="size-2.5" />
              <span>Tools</span>
            </span>
          )}
          {entry.supportsVision && (
            <span className="flex items-center gap-1 bg-teal-50 border border-teal-500/15 px-1.5 py-0.5 rounded-md text-teal-700 font-semibold">
              <Eye className="size-2.5" />
              <span>Vision</span>
            </span>
          )}
          {entry.supportsReasoning && (
            <span className="flex items-center gap-1 bg-amber-50 border border-amber-500/20 px-1.5 py-0.5 rounded-md text-amber-700 font-semibold">
              <Sparkles className="size-2.5" />
              <span>Reasoning</span>
            </span>
          )}
        </div>
      </div>

      {/* Switch Toggle */}
      <div className="shrink-0 pl-1 sm:pl-2">
        <Switch
          checked={entry.enabled}
          onCheckedChange={(checked) => onToggle(entry.modelDbId, checked)}
          className="cursor-pointer"
          aria-label={`Toggle ${entry.displayName}`}
        />
      </div>
    </div>
  )
}

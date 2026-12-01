import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sparkles } from 'lucide-react'

interface FallbackEntry {
  modelDbId: number
  priority: number
  enabled: boolean
  platform: string
  modelId: string
  displayName: string
  sizeLabel: string
  keyCount: number
}

interface ModelSelectorProps {
  value: string
  onChange: (value: string) => void
  availableModels: FallbackEntry[]
}

export function ModelSelector({ value, onChange, availableModels }: ModelSelectorProps) {
  const selectedModel = value === 'auto' ? null : availableModels.find((m) => m.modelId === value)

  return (
    <div className="w-full sm:w-auto min-w-0">
      <Select value={value} onValueChange={(v) => onChange(v ?? 'auto')}>
        <SelectTrigger className="w-full sm:w-[220px] md:w-[240px] h-[36px] bg-white border-slate-200 hover:border-slate-300 rounded-xl px-3 py-1.5 shadow-xs focus:ring-indigo-500/15 outline-none text-slate-700 text-xs font-semibold cursor-pointer">
          <SelectValue placeholder="Select completion model">
            {value === 'auto' ? (
              <span className="flex items-center gap-1.5 font-semibold text-slate-700 truncate">
                <Sparkles className="size-3.5 text-indigo-500 fill-indigo-100 shrink-0" />
                <span className="truncate">Auto (fallback chain)</span>
              </span>
            ) : selectedModel ? (
              <span className="flex items-center gap-2 min-w-0">
                <span className="font-semibold text-slate-700 truncate">{selectedModel.displayName}</span>
                <span className="text-[9px] uppercase tracking-wider font-bold text-indigo-600 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded shrink-0">
                  {selectedModel.platform}
                </span>
              </span>
            ) : (
              <span className="truncate">{value}</span>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="bg-white/95 border-slate-100 shadow-xl rounded-xl z-50 max-w-[calc(100vw-2rem)]">
          <SelectItem value="auto">
            <span className="flex items-center gap-2 font-semibold text-slate-700">
              <Sparkles className="size-3.5 text-indigo-500 fill-indigo-100 shrink-0" />
              <span className="truncate">Auto (fallback chain)</span>
            </span>
          </SelectItem>
          {availableModels.map((m) => (
            <SelectItem key={m.modelDbId} value={m.modelId}>
              <span className="flex items-center justify-between w-full gap-3 min-w-0">
                <span className="font-medium text-slate-700 truncate">{m.displayName}</span>
                <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 bg-slate-50 border border-slate-100 px-1.5 py-0.5 rounded-md shrink-0">
                  {m.platform}
                </span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

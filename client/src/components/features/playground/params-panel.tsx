import { Label } from '@/components/ui/label'
import { SlidersHorizontal, Sparkles } from 'lucide-react'

interface ParamsPanelProps {
  systemPrompt: string
  setSystemPrompt: (value: string) => void
  temperature: number
  setTemperature: (value: number) => void
  maxTokens: number
  setMaxTokens: (value: number) => void
  topP: number
  setTopP: (value: number) => void
}

export function ParamsPanel({
  systemPrompt,
  setSystemPrompt,
  temperature,
  setTemperature,
  maxTokens,
  setMaxTokens,
  topP,
  setTopP,
}: ParamsPanelProps) {
  return (
    <div className="flex flex-col h-full space-y-2.5 sm:space-y-3">
      {/* Title (Desktop inline only; mobile/tablet drawer renders its own header) */}
      <div className="hidden xl:flex items-center justify-between pb-2 border-b border-indigo-500/10 select-none shrink-0">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="size-3.5 text-indigo-500" />
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Parameters</h3>
        </div>
      </div>

      {/* Quick Presets */}
      <div className="space-y-1 select-none shrink-0">
        <Label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Presets</Label>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setTemperature(0.2)
              setTopP(0.95)
            }}
            className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition-all cursor-pointer text-center ${
              temperature === 0.2
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'border-slate-200 bg-slate-50/70 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-600 text-slate-600'
            }`}
          >
            Precise
          </button>
          <button
            type="button"
            onClick={() => {
              setTemperature(0.7)
              setTopP(1.0)
            }}
            className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition-all cursor-pointer text-center ${
              temperature === 0.7 && topP === 1.0
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'border-slate-200 bg-slate-50/70 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-600 text-slate-600'
            }`}
          >
            Balanced
          </button>
          <button
            type="button"
            onClick={() => {
              setTemperature(1.2)
              setTopP(1.0)
            }}
            className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition-all cursor-pointer text-center ${
              temperature === 1.2
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'border-slate-200 bg-slate-50/70 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-600 text-slate-600'
            }`}
          >
            Creative
          </button>
        </div>
      </div>

      {/* System Prompt Instructions */}
      <div className="space-y-1 shrink-0">
        <Label className="text-xs font-semibold text-slate-600">System Instructions</Label>
        <textarea
          value={systemPrompt}
          onChange={(e) => setSystemPrompt(e.target.value)}
          placeholder="You are a helpful coding assistant…"
          rows={2}
          className="w-full bg-white/80 border border-slate-200 px-2.5 py-1.5 rounded-xl text-xs text-slate-700 focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/10 outline-none shadow-xs transition-all leading-normal resize-none"
        />
      </div>

      {/* Temperature Slider */}
      <div className="space-y-1 shrink-0">
        <div className="flex items-center justify-between text-xs">
          <Label className="font-semibold text-slate-600">Temperature</Label>
          <span className="font-mono font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-md tabular-nums text-[11px]">
            {temperature.toFixed(1)}
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="2"
          step="0.1"
          value={temperature}
          onChange={(e) => setTemperature(parseFloat(e.target.value))}
          className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-indigo-600 focus:outline-none"
        />
        <div className="flex items-center justify-between text-[9px] font-bold text-slate-400 uppercase tracking-wide px-0.5">
          <span>Deterministic</span>
          <span>Creative</span>
        </div>
      </div>

      {/* Max Tokens Slider */}
      <div className="space-y-1 shrink-0">
        <div className="flex items-center justify-between text-xs">
          <Label className="font-semibold text-slate-600">Max Tokens</Label>
          <span className="font-mono font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-md tabular-nums text-[11px]">
            {maxTokens}
          </span>
        </div>
        <input
          type="range"
          min="64"
          max="8192"
          step="64"
          value={maxTokens}
          onChange={(e) => setMaxTokens(parseInt(e.target.value, 10))}
          className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-indigo-600 focus:outline-none"
        />
        <div className="flex items-center justify-between text-[9px] font-bold text-slate-400 uppercase tracking-wide px-0.5">
          <span>64 tok</span>
          <span>8192 tok</span>
        </div>
      </div>

      {/* Top P Slider */}
      <div className="space-y-1 shrink-0">
        <div className="flex items-center justify-between text-xs">
          <Label className="font-semibold text-slate-600">Top P</Label>
          <span className="font-mono font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-md tabular-nums text-[11px]">
            {topP.toFixed(2)}
          </span>
        </div>
        <input
          type="range"
          min="0.05"
          max="1.0"
          step="0.05"
          value={topP}
          onChange={(e) => setTopP(parseFloat(e.target.value))}
          className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-indigo-600 focus:outline-none"
        />
        <div className="flex items-center justify-between text-[9px] font-bold text-slate-400 uppercase tracking-wide px-0.5">
          <span>Precise</span>
          <span>Broad</span>
        </div>
      </div>

      <div className="mt-auto pt-1">
        <div className="p-2 bg-indigo-50/40 border border-indigo-500/10 rounded-xl flex gap-2 items-center">
          <Sparkles className="size-3.5 text-indigo-500 shrink-0 fill-indigo-100" />
          <p className="text-[10px] leading-snug text-slate-500 font-medium">
            Auto-synced to View Code snippets.
          </p>
        </div>
      </div>
    </div>
  )
}

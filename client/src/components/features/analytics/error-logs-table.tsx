import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AlertCircle, AlertOctagon } from 'lucide-react'

interface ErrorLog {
  id: number
  platform: string
  error: string
  createdAt: string
}

export function ErrorLogsTable({ errors }: { errors: ErrorLog[] }) {
  if (errors.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center select-none bg-slate-50/40 border border-dashed border-slate-200 rounded-2xl p-6 h-[200px]">
        <div className="size-10 rounded-xl bg-emerald-50 border border-emerald-500/10 flex items-center justify-center text-emerald-500 mb-3 animate-pulse">
          <AlertCircle className="size-5" />
        </div>
        <h4 className="text-xs font-bold text-slate-700">All systems operational</h4>
        <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
          All requests are routing successfully. No gateway errors or failover tracebacks logged.
        </p>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-indigo-500/10 bg-white/60 shadow-xs flex-1 min-w-0">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-slate-50/70 border-b border-slate-100 select-none">
            <TableRow className="border-indigo-500/[0.03] hover:bg-transparent">
              <TableHead className="w-[95px] pl-4 font-bold text-slate-400 text-[10px] uppercase tracking-wide">
                Platform
              </TableHead>
              <TableHead className="font-bold text-slate-400 text-[10px] uppercase tracking-wide">
                Error Message
              </TableHead>
              <TableHead className="text-right pr-4 font-bold text-slate-400 text-[10px] uppercase tracking-wide w-[90px]">
                Time
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {errors.slice(0, 15).map((e) => (
              <TableRow key={e.id} className="border-slate-100 hover:bg-slate-50/60 transition-colors duration-150">
                <TableCell className="pl-4 font-bold text-xs text-rose-600 select-none whitespace-nowrap">
                  <span className="flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                    <AlertOctagon className="size-3 text-rose-500 shrink-0" />
                    <span>{e.platform}</span>
                  </span>
                </TableCell>
                <TableCell className="text-xs text-slate-600 font-semibold max-w-[160px] sm:max-w-[220px] truncate leading-relaxed" title={e.error}>
                  {e.error}
                </TableCell>
                <TableCell className="text-right pr-4 text-[11px] font-mono font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                  {new Date(e.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

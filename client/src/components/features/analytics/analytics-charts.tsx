import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  Legend,
} from 'recharts'

const axisStyle = { fontSize: 10, fill: '#94A3B8', fontWeight: 600 } as const
const gridStyle = 'rgba(99, 102, 241, 0.06)'

export interface PlatformChartDatum {
  platform: string
  requests: number
  avgLatencyMs: number
}

export interface TimelineChartDatum {
  timestamp: string
  successCount: number
  failureCount: number
}

export interface PlatformErrorDatum {
  platform: string
  count: number
}

interface CustomTooltipPayloadItem {
  name?: string
  value?: number | string
  color?: string
  unit?: string
}

interface CustomTooltipProps {
  active?: boolean
  payload?: CustomTooltipPayloadItem[]
  label?: string
  unit?: string
}

function CustomTooltip({ active, payload, label, unit }: CustomTooltipProps) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white/95 backdrop-blur-md border border-indigo-500/15 rounded-xl p-3 shadow-lg text-[11px] font-semibold text-slate-700 select-none">
        <p className="text-slate-400 font-bold mb-1">{label}</p>
        {payload.map((p, idx) => (
          <div key={idx} className="flex items-center gap-2 mt-0.5">
            <span className="size-1.5 rounded-full" style={{ backgroundColor: p.color }} />
            <span>{p.name}:</span>
            <span className="font-mono text-slate-800">
              {p.value} {unit ?? p.unit ?? ''}
            </span>
          </div>
        ))}
      </div>
    )
  }
  return null
}

export function PlatformRequestsChart({ data }: { data: PlatformChartDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <defs>
          <linearGradient id="requestsGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4F46E5" stopOpacity={0.85} />
            <stop offset="100%" stopColor="#818CF8" stopOpacity={0.45} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={gridStyle} />
        <XAxis dataKey="platform" tick={axisStyle} tickLine={false} axisLine={false} />
        <YAxis width={40} tick={axisStyle} tickLine={false} axisLine={false} />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(99,102,241,0.03)', radius: 8 }} />
        <Bar dataKey="requests" name="Requests" fill="url(#requestsGrad)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function PlatformLatencyChart({ data }: { data: PlatformChartDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
        <defs>
          <linearGradient id="latencyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9333EA" stopOpacity={0.85} />
            <stop offset="100%" stopColor="#C084FC" stopOpacity={0.45} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={gridStyle} />
        <XAxis dataKey="platform" tick={axisStyle} tickLine={false} axisLine={false} />
        <YAxis width={46} tick={axisStyle} tickLine={false} axisLine={false} />
        <Tooltip content={<CustomTooltip unit="ms" />} cursor={{ fill: 'rgba(99,102,241,0.03)', radius: 8 }} />
        <Bar dataKey="avgLatencyMs" name="Avg Latency" fill="url(#latencyGrad)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function TimelineChart({ data }: { data: TimelineChartDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <defs>
          <linearGradient id="successArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4F46E5" stopOpacity={0.18} />
            <stop offset="100%" stopColor="#4F46E5" stopOpacity={0.0} />
          </linearGradient>
          <linearGradient id="failureArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EF4444" stopOpacity={0.18} />
            <stop offset="100%" stopColor="#EF4444" stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={gridStyle} />
        <XAxis dataKey="timestamp" tick={axisStyle} tickLine={false} axisLine={false} />
        <YAxis width={40} tick={axisStyle} tickLine={false} axisLine={false} />
        <Tooltip content={<CustomTooltip />} />
        <Legend
          wrapperStyle={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: '#94A3B8' }}
          iconType="circle"
        />

        <Area
          type="monotone"
          dataKey="successCount"
          name="Successful"
          stroke="#4F46E5"
          strokeWidth={2}
          fill="url(#successArea)"
        />

        <Area
          type="monotone"
          dataKey="failureCount"
          name="Failed"
          stroke="#EF4444"
          strokeWidth={2}
          fill="url(#failureArea)"
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function PlatformErrorsChart({ data }: { data: PlatformErrorDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={gridStyle} />
        <XAxis dataKey="platform" tick={axisStyle} tickLine={false} axisLine={false} />
        <YAxis width={40} tick={axisStyle} tickLine={false} axisLine={false} />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(239,68,68,0.03)', radius: 8 }} />
        <Bar dataKey="count" name="Errors" fill="#EF4444" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

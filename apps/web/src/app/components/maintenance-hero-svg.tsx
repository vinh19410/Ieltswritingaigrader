interface MaintenanceHeroSvgProps {
  restored?: boolean
}

export function MaintenanceHeroSvg({ restored = false }: MaintenanceHeroSvgProps) {
  return (
    <svg
      viewBox="0 0 360 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      className="mx-auto mb-5 block h-auto w-full max-w-[340px]"
    >
      {/* Left Zone: On-Premise VPS Server Rack */}
      <rect
        x="28"
        y="24"
        width="76"
        height="80"
        rx="10"
        className="fill-slate-100 stroke-slate-500 dark:fill-slate-800 dark:stroke-slate-500"
        strokeWidth="1.5"
      />
      <rect
        x="35"
        y="36"
        width="62"
        height="14"
        rx="4"
        className="fill-white stroke-slate-200 dark:fill-slate-900 dark:stroke-slate-700"
        strokeWidth="1.2"
      />
      <rect
        x="35"
        y="56"
        width="62"
        height="14"
        rx="4"
        className="fill-white stroke-slate-200 dark:fill-slate-900 dark:stroke-slate-700"
        strokeWidth="1.2"
      />
      <rect
        x="35"
        y="76"
        width="62"
        height="14"
        rx="4"
        className="fill-white stroke-slate-200 dark:fill-slate-900 dark:stroke-slate-700"
        strokeWidth="1.2"
      />
      <circle cx="43" cy="43" r="2.5" className="fill-[#6366F1] dark:fill-[#818CF8]" />
      <circle cx="43" cy="63" r="2.5" className="fill-[#6366F1] dark:fill-[#818CF8]" />
      <circle
        cx="43"
        cy="83"
        r="2.5"
        className={
          restored
            ? 'fill-emerald-600 dark:fill-emerald-400'
            : 'fill-amber-600 dark:fill-amber-400'
        }
      />
      <line x1="52" y1="43" x2="88" y2="43" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth="2" strokeLinecap="round" />
      <line x1="52" y1="63" x2="88" y2="63" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth="2" strokeLinecap="round" />
      <line x1="52" y1="83" x2="88" y2="83" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth="2" strokeLinecap="round" />

      {/* Center Zone: Data Transfer Conduit */}
      <path
        d="M112 64 H232"
        className="stroke-slate-300 dark:stroke-slate-700"
        strokeWidth="2"
        strokeDasharray="4 4"
      />
      <path
        d="M112 64 H230"
        className={
          restored
            ? 'stroke-emerald-600 dark:stroke-emerald-400'
            : 'stroke-[#4F46E5] dark:stroke-[#818CF8] animate-pulse motion-reduce:animate-none'
        }
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={restored ? undefined : '14 14'}
      />
      <path
        d="M223 58 L231 64 L223 70"
        className={
          restored
            ? 'stroke-emerald-600 dark:stroke-emerald-400'
            : 'stroke-[#4F46E5] dark:stroke-[#818CF8]'
        }
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="138"
        cy="64"
        r="3.5"
        className={
          restored
            ? 'fill-emerald-500 dark:fill-emerald-400'
            : 'fill-[#6366F1] dark:fill-[#818CF8] animate-pulse motion-reduce:animate-none'
        }
      />
      <circle
        cx="170"
        cy="64"
        r="3.5"
        className={
          restored
            ? 'fill-emerald-500 dark:fill-emerald-400'
            : 'fill-[#6366F1] dark:fill-[#818CF8] animate-pulse motion-reduce:animate-none'
        }
      />
      <circle
        cx="202"
        cy="64"
        r="3.5"
        className={
          restored
            ? 'fill-emerald-500 dark:fill-emerald-400'
            : 'fill-[#6366F1] dark:fill-[#818CF8] animate-pulse motion-reduce:animate-none'
        }
      />

      {/* Right Zone: Cloudflare Edge Cloud Node */}
      <circle
        cx="286"
        cy="64"
        r="42"
        className={
          restored
            ? 'fill-emerald-50 dark:fill-emerald-950/60'
            : 'fill-indigo-50 dark:fill-indigo-950/60 animate-pulse motion-reduce:animate-none'
        }
      />
      <path
        d="M262 82 H310 C318.8 82 326 74.8 326 66 C326 57.7 319.7 50.9 311.6 50.1 C308.8 40.2 299.7 33 289 33 C277.3 33 267.6 41.5 265.7 52.6 C257.9 53.7 252 60.4 252 68.5 C252 76 256.5 82 262 82 Z"
        className={
          restored
            ? 'fill-white stroke-emerald-600 dark:fill-slate-900 dark:stroke-emerald-400'
            : 'fill-white stroke-[#6366F1] dark:fill-slate-900 dark:stroke-[#818CF8]'
        }
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Inner Edge Shield / Core */}
      <path
        d="M289 48 L299 52.5 V60.5 C299 67.2 294.7 72.8 289 75 C283.3 72.8 279 67.2 279 60.5 V52.5 L289 48 Z"
        className={
          restored
            ? 'fill-emerald-600 dark:fill-emerald-400'
            : 'fill-amber-600 dark:fill-amber-400'
        }
      />
      {restored ? (
        <path
          d="M284.5 61.5 L287.5 64.5 L294 58"
          className="stroke-white dark:stroke-slate-950"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M289 55.5 L285.5 62.5 H289 L288 68.5 L293 60.5 H289.2 L289 55.5 Z"
          className="fill-white dark:fill-slate-950"
        />
      )}
    </svg>
  )
}

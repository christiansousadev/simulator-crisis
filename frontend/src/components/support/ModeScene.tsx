import "./support.css";

// SHORT, SPECIFIC SCENE OF A GAME IN THE CATALOG (B05). Original vector art in the office palette.
// The motion is a gentle loop on the focused preview only; with reduced motion the same frame is
// shown static (support.css). Purely decorative: the caption carries the meaning.
const LESSON_SCENE: Record<string, string> = { academy_triage: "help_desk", academy_diagnosis: "technical_investigation", academy_visit: "field_support" };

export default function ModeScene({ modeId: requested, caption }: { modeId: string; caption: string }) {
  const modeId = LESSON_SCENE[requested] ?? requested;
  return (
    <figure className="mode-scene iz-well overflow-hidden p-3" data-mode={modeId}>
      <svg viewBox="0 0 320 180" className="h-auto w-full" role="img" aria-label={caption}>
        <defs>
          <linearGradient id={`floor-${modeId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2a2f45" />
            <stop offset="1" stopColor="#1b1f30" />
          </linearGradient>
        </defs>
        <rect width="320" height="180" fill={modeId === "night_shift" ? "#0e1222" : `url(#floor-${modeId})`} rx="10" />
        {/* floor diamond */}
        <path d="M160 70 280 128 160 176 40 128Z" fill="#323852" />
        {modeId === "classic" ? <ClassicScene /> : modeId === "field_support" ? <FieldScene /> : modeId === "technical_investigation" ? <InvestigationScene /> : modeId === "night_shift" ? <NightScene /> : modeId === "time_attack" ? <TimeScene /> : modeId === "crisis_room" ? <CrisisScene /> : <HelpDeskScene />}
      </svg>
      <figcaption className="mt-2 text-xs text-ink-300">{caption}</figcaption>
    </figure>
  );
}

function HelpDeskScene() {
  return (
    <g>
      {/* desk */}
      <path d="M110 112 190 82 236 104 156 136Z" fill="#b07a1c" />
      <path d="M110 112 156 136V146L110 122Z" fill="#7a5414" />
      <path d="M156 136 236 104V114L156 146Z" fill="#8f6418" />
      {/* monitor with a moving ticket list */}
      <path d="M170 70 212 54 212 86 170 102Z" fill="#11131d" stroke="#ffd77a" strokeWidth="1.5" />
      <g className="scene-scroll">
        <path d="M175 74 206 62" stroke="#f87171" strokeWidth="3" strokeLinecap="round" />
        <path d="M175 81 206 69" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
        <path d="M175 88 206 76" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round" />
        <path d="M175 95 206 83" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
      </g>
      {/* operator with headset */}
      <ellipse cx="146" cy="128" rx="18" ry="6" fill="#0d0f18" opacity="0.4" />
      <path d="M134 96q12-10 24 0v26h-24Z" fill="#2563eb" />
      <circle cx="146" cy="84" r="10" fill="#e0ac82" className="scene-nod" />
      <path d="M136 82q10-14 20 0" stroke="#1c1c1c" strokeWidth="3" fill="none" className="scene-nod" />
      <path d="M135 84v6l5 2" stroke="#ffd77a" strokeWidth="2" fill="none" className="scene-nod" />
      {/* ringing phone waves */}
      <g className="scene-ring" stroke="#ffd77a" strokeWidth="2" fill="none" strokeLinecap="round">
        <path d="M96 76q-6 6 0 12" />
        <path d="M90 72q-10 10 0 20" />
      </g>
      <rect x="98" y="78" width="12" height="8" rx="2" fill="#ffd77a" />
      {/* colleague walking over */}
      <g className="scene-walk">
        <path d="M244 118q8-8 16 0v18h-16Z" fill="#059669" />
        <circle cx="252" cy="108" r="7" fill="#c68642" />
      </g>
    </g>
  );
}

function FieldScene() {
  return (
    <g>
      {/* the rack the technician is heading to, its port light blinking */}
      <g transform="translate(206 52)">
        <path d="M0 10 14 4 28 10 14 16Z" fill="#475569" />
        <path d="M0 10 14 16V70L0 64Z" fill="#1f2937" />
        <path d="M14 16 28 10V64L14 70Z" fill="#111827" />
        <circle cx="7" cy="30" r="2" fill="#fbbf24" className="scene-ring" />
        <circle cx="7" cy="38" r="1.8" fill="#34d399" />
      </g>
      {/* corridor footprints */}
      <g fill="#4b5563" opacity="0.6">
        <ellipse cx="104" cy="142" rx="4" ry="2" />
        <ellipse cx="124" cy="134" rx="4" ry="2" />
        <ellipse cx="144" cy="126" rx="4" ry="2" />
      </g>
      {/* technician with the toolkit, walking toward the rack */}
      <g className="scene-walk-in">
        <ellipse cx="170" cy="128" rx="12" ry="4" fill="#0d0f18" opacity="0.4" />
        <path d="M160 96q10-9 20 0v26h-20Z" fill="#7c3aed" />
        <circle cx="170" cy="86" r="9" fill="#c68642" />
        <rect x="178" y="108" width="14" height="10" rx="2" fill="#ffd77a" stroke="#b07a1c" strokeWidth="1.5" />
        <path d="M181 108v-3h8v3" stroke="#b07a1c" strokeWidth="1.5" fill="none" />
      </g>
    </g>
  );
}

function InvestigationScene() {
  return (
    <g>
      {/* two monitors: the log stream with one highlighted line, and the service graph */}
      <path d="M118 66 168 46 168 92 118 112Z" fill="#11131d" stroke="#60a5fa" strokeWidth="1.5" />
      <g className="scene-scroll">
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M123 ${74 + i * 7} 163 ${58 + i * 7}`} stroke={i === 2 ? "#fbbf24" : "#475569"} strokeWidth={i === 2 ? 3 : 2} strokeLinecap="round" />
        ))}
      </g>
      <path d="M176 44 226 24 226 70 176 90Z" fill="#11131d" stroke="#60a5fa" strokeWidth="1.5" />
      <circle cx="190" cy="56" r="4" fill="#34d399" />
      <circle cx="212" cy="46" r="4" fill="#f87171" className="scene-ring" />
      <path d="M190 56 212 46" stroke="#94a3b8" strokeWidth="1.5" />
      {/* analyst pointing at the screen */}
      <path d="M120 128q12-10 24 0v22h-24Z" fill="#0891b2" />
      <circle cx="132" cy="116" r="9" fill="#e0ac82" />
      <path d="M144 132 168 104" stroke="#e0ac82" strokeWidth="4" strokeLinecap="round" className="scene-nod" />
    </g>
  );
}

function ClassicScene() {
  return (
    <g>
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i} transform={`translate(${92 + i * 30} ${70 + (i % 2) * 6})`}>
          <path d="M0 10 14 4 28 10 14 16Z" fill="#475569" />
          <path d="M0 10 14 16V60L0 54Z" fill="#1f2937" />
          <path d="M14 16 28 10V54L14 60Z" fill="#111827" />
          <circle cx="7" cy={24 + (i % 3) * 6} r="1.8" fill={i === 2 ? "#f87171" : "#34d399"} className={i === 2 ? "scene-ring" : ""} />
        </g>
      ))}
    </g>
  );
}

// M04: the office at night -- one lamp-lit desk, the on-call phone ringing, a colleague stretching
// and the moon through the window
function NightScene() {
  return (
    <g>
      {/* window with the moon and two stars */}
      <path d="M40 24h96v44H40Z" fill="#141a33" stroke="#2c3560" strokeWidth="2" />
      <circle cx="112" cy="40" r="9" fill="#f5e6b8" />
      <circle cx="116" cy="37" r="8" fill="#141a33" />
      <circle cx="62" cy="36" r="1.5" fill="#cbd5e1" className="scene-ring" />
      <circle cx="80" cy="52" r="1.2" fill="#cbd5e1" />
      {/* lamp light pool on the desk */}
      <ellipse cx="170" cy="112" rx="62" ry="26" fill="#ffd77a" opacity="0.12" />
      <path d="M110 112 190 82 236 104 156 136Z" fill="#8a6418" />
      <path d="M110 112 156 136V146L110 122Z" fill="#5e430f" />
      <path d="M156 136 236 104V114L156 146Z" fill="#6e4f12" />
      {/* desk lamp */}
      <path d="M214 92v-22l-12 -6" stroke="#94a3b8" strokeWidth="2.5" fill="none" />
      <path d="M196 60l12 4-4 8-12-4Z" fill="#ffd77a" />
      {/* monitor */}
      <path d="M170 70 204 57 204 85 170 98Z" fill="#0b0d16" stroke="#60a5fa" strokeWidth="1.5" />
      <g className="scene-scroll">
        <path d="M175 76 199 66" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round" />
        <path d="M175 83 199 73" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
      </g>
      {/* on-call phone ringing */}
      <g className="scene-ring" stroke="#ffd77a" strokeWidth="2" fill="none" strokeLinecap="round">
        <path d="M128 92q-6 6 0 12" />
        <path d="M122 88q-10 10 0 20" />
      </g>
      <rect x="130" y="94" width="12" height="8" rx="2" fill="#ffd77a" />
      {/* operator at the desk */}
      <ellipse cx="160" cy="130" rx="16" ry="5" fill="#000" opacity="0.4" />
      <path d="M148 100q12-10 24 0v24h-24Z" fill="#1d4ed8" />
      <circle cx="160" cy="88" r="9" fill="#d9a27b" className="scene-nod" />
      {/* colleague stretching by the coffee corner */}
      <g className="scene-nod" transform="translate(262 104)">
        <path d="M-8 14q8-8 16 0v18h-16Z" fill="#047857" />
        <circle cx="0" cy="4" r="7" fill="#8d5524" />
        <path d="M-9 14l-6-14M9 14l6-14" stroke="#047857" strokeWidth="3" strokeLinecap="round" />
      </g>
    </g>
  );
}

// M09: a wall clock over the desk with its hand sweeping, a board with four wave marks and the
// cards of the first wave arriving at the operator's screen
function TimeScene() {
  return (
    <g>
      {/* wall clock */}
      <circle cx="72" cy="44" r="24" fill="#f1f5f9" stroke="#475569" strokeWidth="3" />
      {[0, 90, 180, 270].map((a) => (
        <path key={a} d="M72 24v5" stroke="#334155" strokeWidth="2.5" transform={`rotate(${a} 72 44)`} />
      ))}
      <path d="M72 44V31" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
      <path d="M72 44V26" stroke="#ef4444" strokeWidth="1.6" strokeLinecap="round" className="scene-sweep" />
      <circle cx="72" cy="44" r="2.5" fill="#0f172a" />
      {/* board with four wave marks */}
      <rect x="150" y="18" width="140" height="36" rx="5" fill="#1e293b" stroke="#334155" strokeWidth="2" />
      <path d="M162 40h116" stroke="#475569" strokeWidth="4" strokeLinecap="round" />
      <path d="M162 40h52" stroke="#ffd77a" strokeWidth="4" strokeLinecap="round" />
      {[162, 186, 216, 246].map((x, i) => (
        <rect key={x} x={x - 2} y="30" width="4" height="18" rx="1" fill={i < 2 ? "#f8fafc" : "#64748b"} />
      ))}
      {/* desk, monitor and operator */}
      <path d="M110 112 190 82 236 104 156 136Z" fill="#b07a1c" />
      <path d="M110 112 156 136V146L110 122Z" fill="#7c560f" />
      <path d="M156 136 236 104V114L156 146Z" fill="#94680f" />
      <path d="M170 70 204 57 204 85 170 98Z" fill="#0b0d16" stroke="#60a5fa" strokeWidth="1.5" />
      <g className="scene-scroll">
        <path d="M175 76 199 66" stroke="#f87171" strokeWidth="3" strokeLinecap="round" />
        <path d="M175 83 199 73" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
        <path d="M175 90 192 83" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round" />
      </g>
      <ellipse cx="160" cy="130" rx="16" ry="5" fill="#000" opacity="0.35" />
      <path d="M148 100q12-10 24 0v24h-24Z" fill="#7c3aed" />
      <circle cx="160" cy="88" r="9" fill="#c68642" className="scene-nod" />
      {/* the phone of the next call */}
      <g className="scene-ring" stroke="#fbbf24" strokeWidth="2" fill="none" strokeLinecap="round">
        <path d="M128 92q-6 6 0 12" />
      </g>
      <rect x="130" y="94" width="12" height="8" rx="2" fill="#e2e8f0" />
    </g>
  );
}

// M08: the war room table, the lead turned to the team and a status board going red -> amber -> green
function CrisisScene() {
  return (
    <g>
      {/* status board with three services */}
      <rect x="40" y="18" width="110" height="46" rx="5" fill="#111827" stroke="#334155" strokeWidth="2" />
      <circle cx="58" cy="34" r="5" fill="#ef4444" className="scene-ring" />
      <circle cx="58" cy="50" r="5" fill="#f59e0b" />
      <circle cx="96" cy="34" r="5" fill="#22c55e" />
      <path d="M68 34h20M68 50h20M106 34h30" stroke="#64748b" strokeWidth="3" strokeLinecap="round" />
      {/* table */}
      <path d="M100 118 170 90 240 116 170 146Z" fill="#475569" />
      <path d="M100 118 170 146V154L100 126Z" fill="#334155" />
      <path d="M170 146 240 116V124L170 154Z" fill="#3b4a5e" />
      {/* lead standing, pointing at the board */}
      <ellipse cx="128" cy="112" rx="11" ry="4" fill="#000" opacity="0.35" />
      <path d="M120 84q8-7 16 0v26h-16Z" fill="#b91c1c" />
      <circle cx="128" cy="74" r="8" fill="#c68642" className="scene-nod" />
      <path d="M136 88l14-14" stroke="#b91c1c" strokeWidth="4" strokeLinecap="round" />
      {/* two colleagues at the table */}
      <g className="scene-walk-in">
        <ellipse cx="206" cy="132" rx="11" ry="4" fill="#000" opacity="0.35" />
        <path d="M198 104q8-7 16 0v24h-16Z" fill="#0f766e" />
        <circle cx="206" cy="94" r="8" fill="#8d5524" />
      </g>
      <ellipse cx="236" cy="104" rx="11" ry="4" fill="#000" opacity="0.35" />
      <path d="M228 76q8-7 16 0v24h-16Z" fill="#1d4ed8" />
      <circle cx="236" cy="66" r="8" fill="#e0ac69" />
      {/* laptop on the table */}
      <path d="M160 108 184 98 184 112 160 122Z" fill="#0b0d16" stroke="#60a5fa" strokeWidth="1.2" />
    </g>
  );
}

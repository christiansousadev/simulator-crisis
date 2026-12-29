/** @type {import('tailwindcss').Config} */

// UI DESIGN TOKENS (Phase 9). Every HUD/menu colour is a CSS variable defined once in index.css
// (`--ink-900: 25 28 43`), exposed here as a scale so opacity modifiers (`bg-ink-900/80`) still work.
//   ink   petrol-ink neutrals (panels, text)    ok    healthy teal
//   warn  warning amber                             crit  critical coral
//   info  info sky (selection, focus, links)        brand sunflower call-to-action
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const scale = (name) =>
  Object.fromEntries([...SHADES.map((n) => [n, `rgb(var(--${name}-${n}) / <alpha-value>)`]), ["DEFAULT", `rgb(var(--${name}-400) / <alpha-value>)`]]);

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        ink: scale("ink"),
        ok: scale("ok"),
        warn: scale("warn"),
        crit: scale("crit"),
        info: scale("info"),
        brand: scale("brand"),
      },
      borderRadius: {
        // panels 6px, controls 5px, chips 4px: built things, not bubbles
        panel: "0.375rem",
        control: "0.3125rem",
        chip: "0.25rem",
      },
      boxShadow: {
        // panel edge: a 1px inner top highlight plus a soft drop
        glass: "inset 0 1px 0 rgb(255 247 235 / 0.07), 0 12px 32px -12px rgb(4 12 12 / 0.75)",
        pop: "inset 0 1px 0 rgb(255 247 235 / 0.09), 0 18px 48px -14px rgb(4 12 12 / 0.85), 0 0 0 1px rgb(var(--ink-600) / 0.55)",
        lift: "0 6px 18px -6px rgb(4 12 12 / 0.7)",
      },
      // custom breakpoint gating the topbar kpi labels, narrower than the default xl (1280px)
      screens: {
        hd: "1400px",
      },
      // named stacking layers: every overlay picks one of these instead of an ad hoc z-[NN]
      zIndex: {
        hud: "30",
        title: "40",
        dialog: "50",
        system: "80",
        critical: "88",
        tutorial: "90",
        toast: "96",
      },
      // motion tokens: one short scale of durations and shared easings
      transitionDuration: {
        fast: "120ms",
        base: "180ms",
        slow: "320ms",
        glide: "600ms",
      },
      transitionTimingFunction: {
        "out-expo": "cubic-bezier(0.22, 1, 0.36, 1)",
        "in-out-soft": "cubic-bezier(0.65, 0, 0.35, 1)",
      },
      // hud type scale: nothing smaller than `micro` (10px), `caption` for secondary readouts
      fontSize: {
        micro: ["0.625rem", { lineHeight: "0.875rem" }],
        caption: ["0.6875rem", { lineHeight: "1rem" }],
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        heading: ["Gabarito", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        // menu and title face: the lettering of the reception sign (see components/menu/menu.css)
        display: ["Gabarito", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      keyframes: {
        // one-shot resource-counter feedback: the number lifts and settles when it changes
        "count-up": {
          "0%": { transform: "translateY(0)" },
          "30%": { transform: "translateY(-2px) scale(1.06)" },
          "100%": { transform: "translateY(0) scale(1)" },
        },
        "toast-in": {
          "0%": { transform: "translateX(24px) scale(0.98)", opacity: "0" },
          "100%": { transform: "translateX(0) scale(1)", opacity: "1" },
        },
        "toast-out": {
          "0%": { transform: "translateX(0)", opacity: "1" },
          "100%": { transform: "translateX(24px)", opacity: "0" },
        },
        // short reward flourish (achievement / upgrade purchased): pop, then a light sweep
        "reward-pop": {
          "0%": { transform: "scale(0.6) rotate(-8deg)", opacity: "0" },
          "55%": { transform: "scale(1.12) rotate(3deg)", opacity: "1" },
          "100%": { transform: "scale(1) rotate(0)", opacity: "1" },
        },
        "reward-sheen": {
          "0%": { transform: "translateX(-120%) skewX(-18deg)" },
          "100%": { transform: "translateX(220%) skewX(-18deg)" },
        },
        "reward-ring": {
          "0%": { transform: "scale(0.6)", opacity: "0.8" },
          "100%": { transform: "scale(1.9)", opacity: "0" },
        },
        "meter-sheen": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(100%)" },
        },
        // exits mirror the entrances; used with usePresence so a closing dialog stays mounted
        "modal-out": {
          "0%": { transform: "scale(1)", opacity: "1" },
          "100%": { transform: "scale(0.97)", opacity: "0" },
        },
        "backdrop-out": {
          "0%": { opacity: "1" },
          "100%": { opacity: "0" },
        },
        "panel-in": {
          "0%": { transform: "translateY(6px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        "slide-up-in": {
          "0%": { transform: "translateY(14px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        "slide-down-in": {
          "0%": { transform: "translateY(-14px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        "item-in": {
          "0%": { transform: "translateY(8px) scale(0.98)", opacity: "0" },
          "100%": { transform: "translateY(0) scale(1)", opacity: "1" },
        },
        "item-out": {
          "0%": { transform: "scale(1)", opacity: "1" },
          "100%": { transform: "scale(0.96) translateX(-8px)", opacity: "0" },
        },
        // one-shot sweep behind a freshly added row, so new entries are findable
        "item-highlight": {
          "0%": { backgroundColor: "rgba(34, 211, 238, 0.28)" },
          "100%": { backgroundColor: "rgba(34, 211, 238, 0)" },
        },
        "badge-bump": {
          "0%": { transform: "scale(1)" },
          "35%": { transform: "scale(1.35)" },
          "100%": { transform: "scale(1)" },
        },
        // one-shot pulse when a KPI crosses a band (colour comes from currentColor)
        "kpi-band-flash": {
          "0%": { boxShadow: "0 0 0 0 currentColor" },
          "100%": { boxShadow: "0 0 0 10px transparent" },
        },
        "kpi-chip-fly": {
          "0%": { transform: "translateY(0) scale(0.85)", opacity: "0" },
          "15%": { transform: "translateY(-4px) scale(1.05)", opacity: "1" },
          "70%": { transform: "translateY(-16px) scale(1)", opacity: "1" },
          "100%": { transform: "translateY(-26px) scale(1)", opacity: "0" },
        },
        "ready-flash": {
          "0%": { boxShadow: "0 0 0 0 rgba(34, 211, 238, 0.7)" },
          "100%": { boxShadow: "0 0 0 8px rgba(34, 211, 238, 0)" },
        },
        "stamp-in": {
          "0%": { transform: "scale(2.2) rotate(-8deg)", opacity: "0" },
          "60%": { transform: "scale(0.94) rotate(-4deg)", opacity: "1" },
          "100%": { transform: "scale(1) rotate(-4deg)", opacity: "1" },
        },
        "wipe-in": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(0)" },
        },
        "wipe-out": {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(100%)" },
        },
        "ring-pulse": {
          "0%": { transform: "scale(1)", opacity: "0.9" },
          "100%": { transform: "scale(1.5)", opacity: "0" },
        },
        "pop-in": {
          "0%": { transform: "scale(0.4)", opacity: "0" },
          "60%": { transform: "scale(1.1)", opacity: "1" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        // subdued dialog entrance -- pop-in's bounce reads great for a toast/badge but is too
        // playful for a settings/dilemma dialog; this is a plain, professional fade+scale-up
        "modal-in": {
          "0%": { transform: "scale(0.96)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        "backdrop-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        // one-shot horizontal rejection wobble (wrong pick); shake above loops for the screen shake
        "shake-once": {
          "0%, 100%": { transform: "translateX(0)" },
          "20%": { transform: "translateX(-5px)" },
          "40%": { transform: "translateX(4px)" },
          "60%": { transform: "translateX(-3px)" },
          "80%": { transform: "translateX(2px)" },
        },
        shake: {
          "0%, 100%": { transform: "translate(0, 0)" },
          "25%": { transform: "translate(-1.5px, 0.5px)" },
          "50%": { transform: "translate(1.5px, -0.5px)" },
          "75%": { transform: "translate(-1px, -1px)" },
        },
        "spin-slow": {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        "float-up-fade": {
          "0%": { transform: "translateY(0)", opacity: "0" },
          "10%": { opacity: "1" },
          "80%": { opacity: "1" },
          "100%": { transform: "translateY(-28px)", opacity: "0" },
        },
        blink: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.2" },
        },
        "dash-flow": {
          "0%": { strokeDashoffset: "20" },
          "100%": { strokeDashoffset: "0" },
        },
        "fan-spin": {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        "smoke-rise": {
          "0%": { transform: "translateY(0) scale(0.6)", opacity: "0.55" },
          "100%": { transform: "translateY(-22px) scale(1.4)", opacity: "0" },
        },
        "wrench-turn": {
          "0%, 100%": { transform: "rotate(-18deg)" },
          "50%": { transform: "rotate(18deg)" },
        },
        "type-jitter": {
          "0%, 100%": { transform: "translateX(0)" },
          "50%": { transform: "translateX(0.8px)" },
        },
        "steam-rise": {
          "0%": { transform: "translateY(0) scaleX(1)", opacity: "0.7" },
          "100%": { transform: "translateY(-10px) scaleX(1.4)", opacity: "0" },
        },
        "spark-flicker": {
          "0%, 100%": { opacity: "0" },
          "45%": { opacity: "0" },
          "50%": { opacity: "1" },
          "65%": { opacity: "0" },
        },
        "dash-flow-stutter": {
          "0%": { strokeDashoffset: "20" },
          "100%": { strokeDashoffset: "0" },
        },
        "glow-pulse": {
          "0%, 100%": { opacity: "0.25" },
          "50%": { opacity: "0.55" },
        },
        "beacon-flash": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.35" },
        },
        "beacon-sweep": {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        "sweat-drop": {
          "0%": { transform: "translateY(0)", opacity: "0.9" },
          "100%": { transform: "translateY(8px)", opacity: "0" },
        },
        "screen-glow-pulse": {
          "0%, 100%": { opacity: "0.15" },
          "50%": { opacity: "0.35" },
        },
        "ball-volley": {
          "0%, 100%": { transform: "translateX(-11px)" },
          "50%": { transform: "translateX(11px)" },
        },
        // natural, infrequent eye blink (mostly open, briefly shut) rather than a continuous
        // flutter -- each eye's own transformOrigin keeps the squash centered on itself
        "eye-blink": {
          "0%, 90%, 100%": { transform: "scaleY(1)" },
          "95%": { transform: "scaleY(0.12)" },
        },
        "drawer-slide-in": {
          "0%": { transform: "translateX(-16px)", opacity: "0" },
          "100%": { transform: "translateX(0)", opacity: "1" },
        },
        "impact-flash-fx": {
          "0%": { opacity: "0" },
          "12%": { opacity: "0.45" },
          "100%": { opacity: "0" },
        },
        "confetti-fall": {
          "0%": { transform: "translateY(-10vh) rotate(0deg)", opacity: "1" },
          "100%": { transform: "translateY(110vh) rotate(540deg)", opacity: "0.4" },
        },
        "ticker-scroll": {
          "0%": { transform: "translateX(100%)" },
          "100%": { transform: "translateX(-100%)" },
        },
        "combat-text-pop": {
          "0%": { transform: "translateY(0) scale(0.6)", opacity: "0" },
          "15%": { transform: "translateY(0) scale(1.15)", opacity: "1" },
          "30%": { transform: "translateY(0) scale(1)", opacity: "1" },
          // slight elastic overshoot mid-flight, arcade-style, before settling into the rise
          "55%": { transform: "translateY(-8px) scale(1.05)", opacity: "1" },
          "85%": { transform: "translateY(-20px) scale(1)", opacity: "1" },
          "100%": { transform: "translateY(-28px) scale(1)", opacity: "0" },
        },
        // subtle jittery displacement for the defcon-1 hud badge, reading as a stressed video feed
        "defcon-critical-glitch": {
          "0%, 100%": { transform: "translate(0, 0)" },
          "20%": { transform: "translate(-1px, 0.5px)" },
          "40%": { transform: "translate(1px, -0.5px)" },
          "60%": { transform: "translate(-0.5px, -1px)" },
          "80%": { transform: "translate(0.5px, 1px)" },
        },
      },
      animation: {
        "count-up": "count-up 0.45s cubic-bezier(0.22, 1, 0.36, 1)",
        "toast-in": "toast-in 0.32s cubic-bezier(0.22, 1, 0.36, 1) both",
        "toast-out": "toast-out 0.22s ease-in forwards",
        "reward-pop": "reward-pop 0.5s cubic-bezier(0.22, 1, 0.36, 1) both",
        "reward-sheen": "reward-sheen 0.9s cubic-bezier(0.65, 0, 0.35, 1) 0.15s both",
        "reward-ring": "reward-ring 0.8s ease-out both",
        "meter-sheen": "meter-sheen 0.9s ease-out",
        "modal-out": "modal-out 0.16s ease-in forwards",
        "backdrop-out": "backdrop-out 0.16s ease-in forwards",
        "panel-in": "panel-in 0.2s cubic-bezier(0.22, 1, 0.36, 1)",
        "slide-up-in": "slide-up-in 0.32s cubic-bezier(0.22, 1, 0.36, 1) both",
        "slide-down-in": "slide-down-in 0.32s cubic-bezier(0.22, 1, 0.36, 1) both",
        "item-in": "item-in 0.22s cubic-bezier(0.22, 1, 0.36, 1) both",
        "item-out": "item-out 0.2s ease-in forwards",
        "item-highlight": "item-highlight 1.4s ease-out forwards",
        "badge-bump": "badge-bump 0.4s ease-out",
        "kpi-band-flash": "kpi-band-flash 0.7s ease-out",
        "kpi-chip-fly": "kpi-chip-fly 1.4s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        "ready-flash": "ready-flash 0.6s ease-out",
        "stamp-in": "stamp-in 0.45s cubic-bezier(0.22, 1, 0.36, 1) both",
        "wipe-in": "wipe-in 0.28s cubic-bezier(0.65, 0, 0.35, 1) both",
        "wipe-out": "wipe-out 0.3s cubic-bezier(0.65, 0, 0.35, 1) both",
        "ring-pulse": "ring-pulse 1.4s ease-out infinite",
        "pop-in": "pop-in 0.25s ease-out",
        "modal-in": "modal-in 0.18s ease-out",
        "backdrop-in": "backdrop-in 0.15s ease-out",
        "shake-once": "shake-once 0.32s ease-in-out both",
        shake: "shake 0.22s linear infinite",
        "spin-slow": "spin-slow 2.4s linear infinite",
        "float-up-fade": "float-up-fade 1.6s ease-out forwards",
        blink: "blink 1s ease-in-out infinite",
        "dash-flow": "dash-flow 0.8s linear infinite",
        "fan-spin": "fan-spin 1.2s linear infinite",
        "smoke-rise": "smoke-rise 1.4s ease-out infinite",
        "wrench-turn": "wrench-turn 0.4s ease-in-out infinite",
        "type-jitter": "type-jitter 0.18s ease-in-out infinite",
        "steam-rise": "steam-rise 1.6s ease-out infinite",
        "spark-flicker": "spark-flicker 0.6s steps(1, end) infinite",
        "dash-flow-stutter": "dash-flow-stutter 0.5s steps(3, end) infinite",
        "glow-pulse": "glow-pulse 1.8s ease-in-out infinite",
        "beacon-flash": "beacon-flash 0.7s step-start infinite",
        "beacon-sweep": "beacon-sweep 2.2s linear infinite",
        "sweat-drop": "sweat-drop 0.9s ease-in infinite",
        "screen-glow-pulse": "screen-glow-pulse 2.4s ease-in-out infinite",
        "ball-volley": "ball-volley 1.1s ease-in-out infinite",
        "eye-blink": "eye-blink 4s ease-in-out infinite",
        "drawer-slide-in": "drawer-slide-in 0.22s ease-out",
        "impact-flash-fx": "impact-flash-fx 0.5s ease-out",
        "confetti-fall": "confetti-fall 3.2s linear forwards",
        "ticker-scroll": "ticker-scroll 32s linear infinite",
        "combat-text-pop": "combat-text-pop 1.6s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        "defcon-glitch": "defcon-critical-glitch 0.3s steps(2, end) infinite",
      },
    },
  },
  // tone classes built from kpiBands at runtime (utils/kpiBands.ts -> components/common/tone.ts)
  safelist: [{ pattern: /^(text|bg|border)-(ok|warn|crit|info)-(300|400|500)$/ }],
  plugins: [],
}

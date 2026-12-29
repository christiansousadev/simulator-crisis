// Faces share the label's ink so the same artwork works on both sides of a selection change.
type Glyph = { line?: string; face?: string; ink?: string };

function glyph(name: string): Glyph {
  switch (name) {
    case "shift":
    case "resume":
    case "continue":
      return {
        line: "M5 3.5 21 12 5 20.5Z",
        ink: "M5 3.5 21 12 10 14 5 12Z",
        face: "M5 12 10 14 21 12 5 20.5Z",
      };
    case "catalog":
    case "change":
    case "other":
      return {
        line: "m2 7.5 10-5 10 5-10 5zM2 12l10 5 10-5M2 16.5l10 5 10-5",
        face: "M2 7.5 12 12.5 22 7.5v9l-10 5-10-5Z",
        ink: "M2 7.5 12 2.5 22 7.5 12 9.5Z",
      };
    case "career":
      return {
        line: "M2 21h5v-5h5v-5h5V6h5v15ZM3 11l8-8M5 3h6v6",
        face: "M7 16h5v-5h5V6h5v15H7Z",
        ink: "M17 6h5v15h-5Z",
      };
    case "daily":
      return {
        line: "M3 5h18v16H3ZM7.5 2.5V6m9-3.5V6M3 9h18",
        face: "M3 5h18v4H3Z",
        ink: "m12 10 1.7 3.1 3.6.6-2.6 2.5.6 3.5-3.3-1.6-3.3 1.6.6-3.5-2.6-2.5 3.6-.6Z",
      };
    case "saves":
      return {
        line: "M3 3h14l4 4v14H3ZM7 3v6h9V3M7 21v-7h10v7",
        face: "M3 3h4v6h9V3h1l4 4v14h-4v-7H7v7H3Z",
        ink: "M12 3h3v5h-3Z",
      };
    case "hall":
      return {
        line: "M6 3h12l-.6 6.5Q17 14 12 15q-5-1-5.4-5.5ZM6 5H2.5Q2 11 7 11m11-6h3.5q.5 6-4.5 6M12 15v4M7 21h10",
        face: "M6 3h12l-.6 6.5Q17 14 12 15q-5-1-5.4-5.5Z",
        ink: "M14 3h4l-.6 6.5Q17 14 12 15q2-4 2-12ZM10 18h4l2 3H8Z",
      };
    case "settings":
      return {
        line: "M9.5 2h5l.7 3 1.5.9 3-.9 2.4 4.2-2.2 2v1.6l2.2 2-2.4 4.2-3-.9-1.5.9-.7 3h-5l-.7-3-1.5-.9-3 .9-2.4-4.2 2.2-2v-1.6l-2.2-2L4.3 5l3 .9L8.8 5ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z",
        face: "M4.1 12h4.4a3.5 3.5 0 0 0 7 0h4.4v.8l2.2 2-2.4 4.2-3-.9-1.5.9-.7 3h-5l-.7-3-1.5-.9-3 .9-2.4-4.2 2.2-2Z",
      };
    case "credits":
      return {
        line: "M12.5 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 20v-1q0-5 6.5-5t6.5 5v1ZM16 5a3.5 3.5 0 0 1 0 7m2 2q4 1 4 5v1h-3",
        face: "M2 20v-1q0-5 6.5-5t6.5 5v1Z",
      };

    // Console banks
    case "audio":
      return {
        line: "M2 9h4l6-5v16l-6-5H2Zm14-1q4 4 0 8m3-11q6 7 0 14",
        face: "M6 9l6-5v16l-6-5Z",
        ink: "M2 9h4v6H2Z",
      };
    case "graphics":
      return {
        line: "M2 4h20v13H2ZM12 17v4m-5 0h10",
        ink: "m4 15 5-6 5 6Z",
        face: "m9 15 7-9 5 9Z",
      };
    case "camera":
      return {
        line: "M2 6h13v12H2ZM15 10l7-4v12l-7-4Z",
        face: "M2 13h13v5H2Z",
        ink: "M15 10l7-4v12l-7-4ZM5 8h3v3H5Z",
      };
    case "access":
      return {
        line: "M3 8q9 3 18 0M12 10v4m-5 7 5-7 5 7",
        ink: "M15 4.5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM9 9h6l-1.5 6h-3Z",
      };
    case "language":
      return {
        line: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM2.5 12h19M12 2.5q-8 9.5 0 19 8-9.5 0-19Z",
        face: "M12 2.5a9.5 9.5 0 0 1 0 19q8-9.5 0-19Z",
      };
    case "keys":
      return {
        line: "M2 5h20v14H2Zm6 11h8",
        ink: "M5 8h2v2H5Zm4 0h2v2H9Zm4 0h2v2h-2Zm4 0h2v2h-2ZM5 11.5h2v2H5Zm4 0h2v2H9Zm4 0h2v2h-2Zm4 0h2v2h-2Z",
        face: "M2 15h20v4H2Z",
      };

    // Operations, training and classic play
    case "help_desk":
      return {
        line: "M3 12V11a9 9 0 0 1 18 0v5q0 5-6 5h-3M3 11h4v6H3Zm14 0h4v6h-4Z",
        face: "M3 11h4v6H3Zm14 0h4v6h-4Z",
        ink: "M10 19.5h5v3h-5Z",
      };
    case "field_support":
      return {
        line: "M2 8h20v12H2Zm6 0V4h8v4M2 13h20M7 12v3m10-3v3",
        face: "M2 13h20v7H2Z",
      };
    case "technical_investigation":
      return {
        line: "M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM5 11h2l2-4 2 6 2-3h2",
        ink: "M14 17l3-3 5 5q2 3-2 4Z",
      };
    case "night_shift":
      return {
        line: "M12 2a10 10 0 1 0 10 12Q10 17 12 2Z",
        face: "M12 2a10 10 0 1 0 10 12Q10 17 12 2Z",
        ink: "m18 2 1.2 3.8L23 7l-3.8 1.2L18 12l-1.2-3.8L13 7l3.8-1.2Z",
      };
    case "it_management":
      return {
        line: "M11 3A9 9 0 1 0 21 13H11Z",
        ink: "M14 1.5v8.5h8.5q-1-7.5-8.5-8.5Z",
        face: "m11 13 10 0a9 9 0 0 1-17 4Z",
      };
    case "managed_services":
      return {
        line: "m3 7 11-5v19H3Zm11 0 7 3v11h-7M7 10l3-1m-3 5 3-1",
        face: "m14 7 7 3v11h-7Z",
        ink: "M7 17h3v4H7Z",
      };
    case "isp_support":
      return {
        line: "M5 4a10 10 0 0 0 0 14M8 7a6 6 0 0 0 0 8M19 4a10 10 0 0 1 0 14m-3-11a6 6 0 0 1 0 8",
        ink: "M14.7 11a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 1 1 5.4 0ZM12 11l4 11H8Z",
      };
    case "crisis_room":
      return {
        line: "M5 17l1-6a6 6 0 0 1 12 0l1 6ZM12 1v1M4 4l-1-1m17 1 1-1M2 10h1m18 0h1",
        face: "M5 17l1-6a6 6 0 0 1 12 0l1 6Z",
        ink: "M3 19h18l1 3H2ZM10.5 8.5h3l-.6 5h-1.8Zm.5 6h2v1.8h-2Z",
      };
    case "time_attack":
      return {
        line: "M20.5 13.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0ZM9 2h6m-3 0v3m6 2 2-2",
        ink: "m15 7-8 8h4l-2 5 8-8h-4Z",
      };
    case "survival":
      return {
        line: "M12 2 3 5v5q0 8 9 12 9-4 9-12V5ZM4 12h4l2-4 3 8 2-4h5",
        face: "M3 12h5l2-4 3 8 2-4h6q-2 7-9 10-8-4-9-10Z",
      };
    case "academy_triage":
      return {
        line: "M8 5H4v17h16V5h-4M8 13l3 3 5-6",
        ink: "M8 2h8v5H8Z",
        face: "M4 17h16v5H4Z",
      };
    case "academy_diagnosis":
    case "chaos_engineering_drill":
      return {
        line: "M8 2h8m-7 0v8L3 20v1h18v-1l-6-10V2",
        face: "M6 15h12l3 6H3Z",
        ink: "M11 16h2v2h-2Zm3-4h2v2h-2Z",
      };
    case "academy_visit":
      return {
        line: "M20 10q0 4-8 12Q4 14 4 10a8 8 0 1 1 16 0Z",
        ink: "M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
        face: "M6 15h12l-6 7Z",
      };
    case "classic":
      return {
        line: "M3 3h18v7H3Zm0 11h18v7H3ZM7 6.5h2m-2 11h2",
        face: "M14 3h7v7h-7Zm0 11h7v7h-7Z",
      };

    // Campaign, resume and result actions
    case "black_friday_rush":
      return {
        line: "M2 3h3l3 12h10l4-9H6",
        face: "M6 6h16l-4 9H8Z",
        ink: "M11 20a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm8 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
      };
    case "ransomware_infiltration":
      return {
        line: "M4 10h16v11H4Zm3 0V7a5 5 0 0 1 10 0v3",
        face: "M4 10h16v11H4Z",
        ink: "M14 14.5a2 2 0 1 0-3 1.7V19h2v-2.8q1-.5 1-1.7Z",
      };
    case "ddos_global":
      return {
        line: "M3 3l5 5m-4 0h4V4m13-1-5 5m4 0h-4V4M3 21l5-5m-4 0h4v4m13 1-5-5m4 0h-4v4",
        ink: "M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z",
      };
    case "deployment_rollback":
    case "restart":
    case "again":
      return {
        line: "M4 8a9 9 0 1 1 0 9",
        ink: "M2 2v9h9Z",
      };
    case "third_party_outage":
      return {
        line: "M3 3l4 4M17 17l4 4M6 12 3 9l6-6 3 3Zm6 6 6-6 3 3-6 6Zm0-4 2 2m0-6 2 2",
        face: "M3 9l6-6 3 3-6 6Zm9 9 6-6 3 3-6 6Z",
      };
    case "sandbox":
      return {
        line: "m12 2 9 5v10l-9 5-9-5V7Zm0 20V12l9-5M3 7l9 5",
        face: "M12 22V12l9-5v10Z",
      };
    case "builder":
      return {
        line: "M4 15 16 3l5 5L9 20l-7 2Z",
        ink: "m13 6 3-3 5 5-3 3ZM4 15l5 5-7 2Z",
      };
    case "challenge":
      return {
        line: "M5 22V3h15l-4 5 4 5H5",
        face: "M5 3h15l-4 5 4 5H5Z",
      };
    case "records":
      return {
        line: "M3 20v-9h6v9m0-9V4h6v16m0-6h6v6M2 20h20",
        face: "M3 11h6v9H3Zm12 3h6v6h-6Z",
        ink: "M9 4h6v16H9Z",
      };
    case "cosmetics":
      return {
        line: "M3 3h16v8H3Zm16 4h3v8H12v3",
        face: "M3 7h16v4H3Z",
        ink: "M10 16h4v7h-4Z",
      };
    case "history":
      return {
        line: "M4 8a9 9 0 1 1 0 8m8-9v5l4 2",
        ink: "M2 3v7h7Z",
      };
    case "guide":
      return {
        line: "M12 6 2 4v14l10 2 10-2V4ZM12 6v14",
        face: "M12 6 2 4v14l10 2Z",
      };
    case "abandon":
      return {
        line: "M8 2h8l6 6v8l-6 6H8l-6-6V8Z",
        ink: "M8 8h8v8H8Z",
      };
    case "exit":
    case "menu":
      return {
        line: "M13 6V3H3v18h10v-3m-4-6h13m-5-5 5 5-5 5",
        face: "M3 3h4v18H3Z",
      };
    case "next":
      return { ink: "M3 4v16l12-8Zm14 0h4v16h-4Z" };
    default:
      return { line: "m9 5 7 7-7 7" };
  }
}

export default function MenuGlyph({ name }: { name: string }) {
  const { line, face, ink } = glyph(name);
  return (
    <svg className="m-glyph" viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false">
      {face && <path d={face} opacity=".36" />}
      {ink && <path d={ink} />}
      {line && <path d={line} stroke="currentColor" fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

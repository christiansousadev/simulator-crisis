// Custom lettering. The cut in the last counter follows the pulse on the
// office dashboard. A single figure rolls over when the game first loads.
export default function Wordmark({ flip = false, as: Tag = "h1", className = "" }: { flip?: boolean; as?: "h1" | "p"; className?: string }) {
  return (
    <Tag className={`m-sign ${className}`} aria-label="IncidentZero">
      <svg viewBox="0 0 386 164" aria-hidden="true" focusable="false">
        <g transform="translate(27 3) skewX(-9)" fill="currentColor" fillRule="evenodd">
          {/* INCIDENT */}
          <path d="M0 0H16V50H0Z M23 0H39L57 26V0H72V50H56L38 24V50H23Z
                   M89 0H125V13H97L94 16V34L97 37H125V50H89L78 39V11Z
                   M131 0H147V50H131Z M154 0H193L205 12V38L193 50H154Z M170 13V37H185L189 33V17L185 13Z
                   M211 0H252V12H227V19H249V30H227V38H252V50H211Z
                   M258 0H274L292 26V0H307V50H291L273 24V50H258Z M313 0H357L355 14H342V50H326V14H313Z" />
          {/* ZERO */}
          <g className="m-sign-gold" transform="translate(0 58)">
            <path d="M0 0H81V22L37 74H81V98H0V75L44 24H0Z
                     M88 0H166V23H117V38H161V59H117V75H166V98H88Z
                     M173 0H241L259 18V50L244 65L264 98H230L212 68H202V98H173Z
                     M202 24V46H225L230 41V29L225 24Z" />
            <g data-flip={flip || undefined} className="m-sign-counter">
              {flip && <path className="m-one" d="M280 20L306 0H333V98H304V33L280 46Z" />}
              <path className="m-zero" d="M287 0H334L353 19V79L334 98H287L268 79V19Z
                       M315 17L287 55H305L298 84L334 41H315L324 17Z" />
            </g>
          </g>
        </g>
      </svg>
    </Tag>
  );
}

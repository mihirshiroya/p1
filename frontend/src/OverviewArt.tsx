// A small isometric scene, drawn in layers so the connector lines pass behind the tiles.
export default function OverviewArt() {
  return (
    <svg aria-hidden="true" className="scene" viewBox="0 0 440 158" fill="none">
      <defs>
        <linearGradient id="face" x2=".75" y2="1">
          <stop stopColor="#c5afff" />
          <stop offset=".57" stopColor="#9065ff" />
          <stop offset="1" stopColor="#7951ed" />
        </linearGradient>
        <linearGradient id="edge">
          <stop stopColor="#9674ff" />
          <stop offset=".47" stopColor="#7552ff" />
          <stop offset=".51" stopColor="#5029da" />
          <stop offset="1" stopColor="#8660ff" />
        </linearGradient>
        <pattern id="grid" width="86" height="46" patternUnits="userSpaceOnUse">
          <path stroke="#af99ed" strokeWidth=".65" d="M0 0 86 46M0 46 86 0" />
        </pattern>
        <linearGradient id="fade">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".53" stopColor="white" />
        </linearGradient>
        <mask id="mask">
          <path fill="url(#fade)" d="M0 0h440v158H0z" />
        </mask>
        <g id="plate" strokeLinejoin="round">
          <path fill="url(#edge)" d="M-84 -1v12q0 4 6 7l70 37q8 4 16 0l70-37q6-3 6-7V-1Z" />
          <path
            stroke="#eee7ff"
            strokeWidth="1.3"
            fill="url(#face)"
            d="M-80-5 -8-43q8-4 16 0L80-5q8 5 0 10L8 43q-8 4-16 0L-80 5q-8-5 0-10Z"
          />
          <path stroke="white" strokeOpacity=".32" d="M-70 0 0-37 70 0 0 37Z" />
          <path stroke="white" strokeWidth="2.3" strokeLinecap="round" d="M-68 16l8 4.2m4 2.2 2 1" />
        </g>
        <g id="chip">
          <path fill="#ac98f8" d="M-13 0 0 7 13 0v13L0 20l-13-7Z" />
          <path fill="#8864ec" d="M0 7v13l13-7V0Z" />
          <path d="M-13 0 0-7 13 0 0 7Z" fill="#dfd4ff" stroke="white" />
        </g>
      </defs>
      <g mask="url(#mask)">
        <path fill="url(#grid)" opacity=".45" d="M0 0h440v158H0z" />
        <g stroke="#a187f8" strokeWidth="1.3">
          <path d="M0 92h96l70-37 98 53 75-41 52 1 64-35M79-4l48 27h56l102 55 66-35 29 1L464 0M90 166l82-43h41l78-42 112 59h42" />
          <path
            d="M56 46l98 52h62m107 0h42l61-33M224 0l40 22 41-22M373 161l-65-35"
            strokeDasharray="3 4"
          />
          {[
            [96, 92],
            [166, 55],
            [127, 23],
            [172, 123],
            [391, 68],
            [379, 44],
            [403, 140],
            [154, 98],
            [366, 98],
          ].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="3" fill="#fff" />
          ))}
        </g>
      </g>
      <use href="#chip" transform="translate(131 64) scale(.68)" />
      <use href="#chip" transform="translate(185 107) scale(.88)" />
      <use href="#chip" transform="translate(383 28) scale(.85)" />
      <use href="#chip" transform="translate(399 99) scale(1.1)" />
      <g transform="translate(277 54)">
        <use href="#plate" y="39" opacity=".38" />
        <use href="#plate" y="20" opacity=".77" />
        <use href="#plate" />
        <path
          stroke="white"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M-14-10 -28 0 -14 10M14-10 28 0 14 10M6-14 -6 14"
          transform="matrix(.97 -.51 .97 .51 0 0)"
        />
      </g>
    </svg>
  )
}

/**
 * New York drawn in single lines, for the bottom of the footer: the Brooklyn Bridge on the left,
 * One World Trade Center over Lower Manhattan, then Midtown with the Empire State Building,
 * the Chrysler Building's stacked arches, the thin tower of 432 Park Avenue, and a rooftop
 * water tower. A few windows are lit amber. Purely decorative.
 */

const BASE = 150;
const DECK = 126;

/** Plain blocks with flat roofs: [x, width, height]. */
const BLOCKS: readonly [number, number, number][] = [
  [344, 30, 40],
  [376, 22, 58],
  [400, 34, 46],
  [436, 30, 74],
  [530, 30, 62],
  [562, 24, 90],
  [588, 36, 52],
  [626, 24, 38],
  [668, 28, 46],
  [698, 30, 64],
  [730, 26, 52],
  [826, 30, 72],
  [858, 24, 50],
  [934, 30, 58],
  [998, 34, 68],
  [1034, 28, 48],
  [1064, 40, 38],
  [1106, 30, 54],
  [1138, 40, 34],
  [1180, 20, 44],
];

/** Lit windows: [x, y]. */
const WINDOWS: readonly [number, number][] = [
  [354, 124],
  [386, 104],
  [444, 92],
  [452, 118],
  [496, 120],
  [504, 96],
  [540, 104],
  [570, 76],
  [576, 112],
  [600, 116],
  [708, 102],
  [740, 118],
  [786, 66],
  [796, 112],
  [836, 94],
  [868, 120],
  [903, 98],
  [944, 110],
  [978, 54],
  [982, 96],
  [1010, 100],
  [1116, 112],
  [1150, 128],
];

/** Where the main cable hangs between the two towers, as a share of the way across. */
function cableY(t: number): number {
  return 58 * (1 - t) ** 2 + 2 * 132 * t * (1 - t) + 58 * t ** 2;
}

/** The vertical hangers from the main span's cable down to the deck. */
const HANGERS = Array.from({ length: 13 }, (_, i) => {
  const t = (i + 1) / 14;
  return { x: 70 + 180 * t, y: cableY(t) };
});

const blockPath = ([x, w, h]: readonly [number, number, number]) => `M${x} ${BASE} V${BASE - h} H${x + w} V${BASE}`;

/** One of the bridge's stone towers with its two pointed arches. */
const towerPath = (x: number) =>
  `M${x} ${BASE} V56 H${x + 24} V${BASE} M${x - 2} 62 H${x + 26} M${x + 4} ${DECK} V98 L${x + 7} 91 L${x + 10} 98 V${DECK} M${x + 14} ${DECK} V98 L${x + 17} 91 L${x + 20} 98 V${DECK}`;

export function NewYorkSkyline({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 1200 180" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {/* The Brooklyn Bridge: deck, two towers, the hanging cables and their hangers. */}
      <g stroke="currentColor" strokeWidth="1.2">
        <path d={`M0 ${DECK} H330`} strokeOpacity="0.45" />
        <path d={`${towerPath(58)} ${towerPath(238)}`} strokeOpacity="0.45" />
        <path d="M0 120 Q46 112 70 58 Q160 132 250 58 Q274 112 330 120" strokeOpacity="0.4" />
        <path d={HANGERS.map(({ x, y }) => `M${x.toFixed(1)} ${y.toFixed(1)} V${DECK}`).join(" ")} strokeOpacity="0.16" strokeWidth="1" />
        <path d="M12 118 V126 M24 115 V126 M36 111 V126 M48 104 V126 M272 104 V126 M284 111 V126 M296 115 V126 M308 118 V126" strokeOpacity="0.16" strokeWidth="1" />
      </g>

      <g stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2">
        {BLOCKS.map((block) => (
          <path key={block[0]} d={blockPath(block)} />
        ))}

        {/* One World Trade Center: a square base, then facets that taper to a square top and the spire. */}
        <path d="M486 150 V112 L492 30 H508 L514 112 V150 M486 112 H514" />
        <path d="M486 112 L508 30 M514 112 L492 30" strokeOpacity="0.22" />
        <path d="M500 30 V4" />

        {/* The Empire State Building: setbacks stepping in to the mast. */}
        <path d="M760 150 V100 H766 V88 H772 V74 H778 V44 H782 V36 H786 V26 H794 V36 H798 V44 H802 V74 H808 V88 H814 V100 H820 V150" />
        <path d="M790 26 V2" />
        <path d="M778 56 H802 M778 66 H802 M772 82 H808 M766 94 H814" strokeOpacity="0.16" />

        {/* The Chrysler Building: the shaft, three stacked arches of the crown, and the needle. */}
        <path d="M886 150 V86 H890 V70 H920 V86 H924 V150" />
        <path d="M890 70 Q905 50 920 70 M894 62 Q905 44 916 62 M898 54 Q905 38 912 54 M905 42 V8" />

        {/* 432 Park Avenue: a thin square tower with an even grid. */}
        <path d="M972 150 V24 H988 V150" />
        <path d="M972 40 H988 M972 56 H988 M972 72 H988 M972 88 H988 M972 104 H988 M972 120 H988 M972 136 H988" strokeOpacity="0.14" />

        {/* A water tower on a roof. */}
        <path d="M1078 112 V102 M1090 112 V102 M1076 102 V90 H1092 V102 Z M1075 90 L1084 82 L1093 90" />
      </g>

      {/* The river in front. */}
      <g stroke="currentColor" strokeWidth="1">
        <path d={`M0 ${BASE} H1200`} strokeOpacity="0.35" />
        <path d="M40 164 H180 M260 164 H420 M560 166 H660 M720 168 H820 M940 164 H1080" strokeOpacity="0.16" strokeDasharray="6 10" />
        <path d="M120 174 H260 M480 174 H600 M860 176 H1020" strokeOpacity="0.1" strokeDasharray="4 12" />
      </g>

      <g fill="#F4A24C">
        {WINDOWS.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="3" height="4" opacity="0.85" />
        ))}
        <rect x="904" y="56" width="2" height="3" opacity="0.9" />
        <rect x="904" y="64" width="2" height="3" opacity="0.9" />
      </g>
    </svg>
  );
}

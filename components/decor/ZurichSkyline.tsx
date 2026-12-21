/**
 * Zurich drawn in single lines, for the bottom of the footer: the Alps far behind,
 * Prime Tower on the left, St. Peter with its big clock, the Fraumünster spire,
 * the Limmat, the two towers of the Grossmünster, and old town roofs down to the lake.
 * A few windows are lit amber. Purely decorative.
 */

/** Old town roofs as gables: [x, width, height]. */
const ROOFS: readonly [number, number, number][] = [
  [170, 34, 34],
  [206, 26, 44],
  [234, 38, 30],
  [274, 30, 52],
  [306, 40, 38],
  [348, 28, 46],
  [378, 44, 34],
  [424, 30, 50],
  [456, 36, 40],
  [892, 34, 42],
  [928, 28, 52],
  [958, 42, 36],
  [1002, 30, 46],
  [1034, 38, 32],
  [1074, 28, 44],
  [1104, 40, 38],
  [1146, 34, 30],
];

/** Lit windows: [x, y]. */
const WINDOWS: readonly [number, number][] = [
  [114, 70],
  [124, 92],
  [110, 118],
  [128, 132],
  [286, 132],
  [318, 128],
  [436, 124],
  [522, 118],
  [641, 124],
  [801, 104],
  [858, 116],
  [940, 128],
  [1014, 126],
  [1116, 130],
];

const BASE = 150;

function roofPath([x, w, h]: readonly [number, number, number]): string {
  const wall = BASE - h + w * 0.35;
  return `M${x} ${BASE} V${wall} L${x + w / 2} ${BASE - h} L${x + w} ${wall} V${BASE}`;
}

const FLOORS = Array.from({ length: 13 }, (_, i) => 48 + i * 8);

export function ZurichSkyline({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 1200 180" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {/* The Alps, far away. */}
      <path
        d="M0 104 L48 92 L80 98 L124 74 L150 86 L196 70 L232 80 L268 58 L300 76 L344 68 L392 86 L440 78 L480 90 L540 72 L572 82 L620 60 L652 54 L690 72 L736 66 L780 84 L830 76 L878 62 L912 70 L960 56 L1000 74 L1044 68 L1090 86 L1140 78 L1200 92"
        stroke="currentColor"
        strokeOpacity="0.16"
        strokeWidth="1"
      />
      <path d="M620 60 L636 68 L652 54 M268 58 L280 66 L300 76 M960 56 L972 64" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1" />

      <g stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2">
        {/* Prime Tower: a glass slab that widens towards the top. */}
        <path d="M104 150 L98 40 L142 40 L136 150" />
        {FLOORS.map((y) => (
          <path key={y} d={`M${100 + (y - 40) * 0.055} ${y} H${140 - (y - 40) * 0.055}`} strokeOpacity="0.14" />
        ))}

        {ROOFS.map((roof) => (
          <path key={roof[0]} d={roofPath(roof)} />
        ))}

        {/* St. Peter: square tower, the large clock face, a steep spire. */}
        <path d="M506 150 V74 H540 V150 M502 74 L523 22 L544 74" />
        <circle cx="523" cy="90" r="10" />
        <path d="M523 90 V83 M523 90 L528 93" strokeOpacity="0.6" />

        {/* Fraumünster: nave and the slender pointed spire. */}
        <path d="M576 150 V112 L596 100 H630 M630 150 V76 H650 V150 M627 76 L640 10 L653 76" />

        {/* Grossmünster: two towers with domed tops, the church between them. */}
        <path d="M786 150 V72 H814 V150 M846 150 V72 H874 V150 M814 112 H846 M780 150 V118 H786 M874 118 H884 V150" />
        <path d="M786 72 C786 54 800 46 800 46 C800 46 814 54 814 72 M846 72 C846 54 860 46 860 46 C860 46 874 54 874 72 M800 46 V36 M860 46 V36" />
        <path d="M792 92 H808 M852 92 H868" strokeOpacity="0.5" />
      </g>

      {/* The Limmat between the two old town banks, and the lake in front. */}
      <g stroke="currentColor" strokeWidth="1">
        <path d="M0 150 H1200" strokeOpacity="0.35" />
        <path d="M676 158 Q700 154 724 158 T772 158" strokeOpacity="0.28" />
        <path d="M40 164 H180 M260 164 H420 M560 166 H660 M720 168 H820 M940 164 H1080" strokeOpacity="0.16" strokeDasharray="6 10" />
        <path d="M120 174 H260 M480 174 H600 M860 176 H1020" strokeOpacity="0.1" strokeDasharray="4 12" />
      </g>

      <g fill="#F4A24C">
        {WINDOWS.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="3" height="4" opacity="0.85" />
        ))}
      </g>
    </svg>
  );
}

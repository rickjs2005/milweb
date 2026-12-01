import { LOBBY, MONOGRAM, PLANES, SILHOUETTE, VIEW, WING_GLASS, pathOf, planeProgress, pointAlong } from "./outline";

interface Props {
  /** 0..1: how much of the headquarters has arrived. */
  progress: number;
  /** Everything is in: the glass lights and the monogram appears. */
  ready: boolean;
}

const OUTLINE = pathOf(SILHOUETTE);
const MARK = pathOf(MONOGRAM);

/**
 * The loading itself: a line of light draws the headquarters as its bytes arrive. Nothing
 * here moves by a clock — every stroke is as long as the progress says.
 */
export function BuildingTrace({ progress, ready }: Props) {
  const drawn = Math.min(1, progress * 1.06);
  const [hx, hy] = pointAlong(SILHOUETTE, drawn);
  const lit = ready ? 1 : 0;

  return (
    <svg
      viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
      className="h-full w-full overflow-visible"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      data-testid="loading-picture"
      data-progress={progress.toFixed(2)}
    >
      {/* The water in front of the building: the same outline, faint. */}
      <g opacity="0.13" transform={`translate(0 ${2 * VIEW.ground}) scale(1 -1)`}>
        <path d={OUTLINE} fill="none" stroke="var(--color-paper)" />
      </g>
      <line x1={-3000} y1={VIEW.ground} x2={4000} y2={VIEW.ground} stroke="var(--color-line)" />

      {/* Where the light is going to pass. */}
      <path d={OUTLINE} fill="none" stroke="var(--color-line)" strokeWidth="1.2" />
      {PLANES.map((plane, index) => (
        <path key={index} d={pathOf(plane)} fill="none" stroke="var(--color-line)" />
      ))}

      {/* The glass, which only lights when everything is in. */}
      <path d={pathOf(LOBBY, true)} fill="var(--color-signal)" className="transition-opacity duration-700" opacity={0.2 * lit} />
      <path d={pathOf(WING_GLASS, true)} fill="var(--color-signal)" className="transition-opacity duration-700" opacity={0.12 * lit} />

      {/* The outline: a wide soft stroke under a sharp one, both as long as the progress. */}
      {drawn > 0 && (
        <>
          <path
            d={OUTLINE}
            fill="none"
            stroke="var(--color-signal)"
            strokeOpacity="0.2"
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray={`${drawn} 1`}
          />
          <path
            d={OUTLINE}
            fill="none"
            stroke="var(--color-signal)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray={`${drawn} 1`}
          />
        </>
      )}

      {/* The planes of stone, one after another. */}
      {PLANES.map((plane, index) => {
        const amount = planeProgress(index, progress);
        if (amount <= 0) return null;
        return (
          <path
            key={index}
            d={pathOf(plane)}
            fill="none"
            stroke={ready ? "var(--color-signal)" : "var(--color-paper)"}
            strokeOpacity={ready ? 0.9 : 0.72}
            strokeWidth="1.4"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray={`${amount} 1`}
          />
        );
      })}

      {/* The monogram on the slab. */}
      <path
        d={MARK}
        fill="none"
        stroke="var(--color-signal)"
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
        className="transition-opacity duration-700"
        opacity={lit}
      />

      {/* The point of the pen. */}
      {!ready && drawn > 0 && drawn < 1 && (
        <>
          <circle cx={hx} cy={hy} r="13" fill="var(--color-signal)" opacity="0.22" />
          <circle cx={hx} cy={hy} r="4.5" fill="var(--color-paper)" />
        </>
      )}
    </svg>
  );
}

import { HEIGHT, SPACING, THEMES, WIDTH, type LaidOut, type ThemeId } from "../deck-layout";
import { MONO, SANS, SERIF } from "../wrap";

/** One slide, drawn from the same layout as the PowerPoint file. */
export function SlideView({ slide, theme: id, number, className }: { slide: LaidOut; theme: ThemeId; number: number; className?: string }) {
  const theme = THEMES[id];
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`Slide ${number}: ${slide.title}`} className={className}>
      <rect width={WIDTH} height={HEIGHT} fill={`#${theme.back}`} />
      {slide.parts.map((part, i) => {
        if (part.kind === "shape") return <rect key={i} x={part.x} y={part.y} width={part.width} height={part.height} fill={`#${theme[part.fill]}`} />;
        const step = part.size * SPACING;
        if (part.kind === "code") return (
          <g key={i} fontSize={part.size} fontFamily={MONO} fontWeight="bold">
            {part.lines.map((line, j) => (
              <text key={j} x={part.x} y={part.y + step * (j + 0.73)} style={{ whiteSpace: "pre" }}>
                {line.map((run, k) => <tspan key={k} fill={`#${theme[run.colour]}`}>{run.text}</tspan>)}
              </text>
            ))}
          </g>
        );
        let y = part.y - part.gap;
        return (
          <g key={i} fontSize={part.size} fontFamily={part.serif ? SERIF : SANS} fill={`#${theme[part.colour]}`}>
            {part.paragraphs.map(({ lines }, j) => {
              y += part.gap;
              return (
                <g key={j}>
                  {part.bullets && <circle cx={part.x + 6} cy={y + step * 0.52} r={part.size * 0.13} fill={`#${theme.text}`} />}
                  {lines.map((line, k) => {
                    y += step;
                    return (
                      <text key={k} x={part.align === "right" ? part.x + part.width : part.x + (part.bullets ? 26 : 0)} y={y - step * 0.27} textAnchor={part.align === "right" ? "end" : "start"} style={{ whiteSpace: "pre" }}>
                        {line.map((run, l) => <tspan key={l} fontWeight={run.bold ? "bold" : "normal"}>{run.text}</tspan>)}
                      </text>
                    );
                  })}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

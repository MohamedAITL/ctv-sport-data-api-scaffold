import { forwardRef, type CSSProperties } from "react";
import type { TeamRow } from "@/types/standings";
import { type LayoutConfig, zoneColor } from "@/config/defaultLayout";
import { POSTER_FONT } from "@/config/posterFont";

interface PosterProps {
  rows: TeamRow[];
  layout: LayoutConfig;
  templateSrc: string;
  logoOverrides: Record<string, string>;
}

const centered = (x: number, y: number): CSSProperties => ({
  position: "absolute",
  left: x,
  top: y,
  transform: "translate(-50%, -50%)",
  textAlign: "center",
  direction: "ltr",
  whiteSpace: "nowrap",
});

// The exact 1080x1350 export node. Base template is the bottom layer; a mask
// covers the old rows; new rows are drawn on top. Captured as-is by html-to-image.
const Poster = forwardRef<HTMLDivElement, PosterProps>(function Poster(
  { rows, layout, templateSrc, logoOverrides },
  ref
) {
  const L = layout;
  const T = L.table;
  const total = rows.length;
  const groups = groupsOf(rows);

  // A long table (20-team leagues, 36-team UCL league phase) is split into two
  // side-by-side columns rather than squeezed into one, so every row keeps a
  // readable size. Botola's 16 rows stay in one column, unchanged. A group's
  // title counts as a line, and a group is never split between columns.
  const lineCount = total + (groups ? groups.length : 0);
  const wanted =
    T.columns === "auto"
      ? lineCount > T.threeColFrom
        ? 3
        : lineCount > T.twoColFrom
        ? 2
        : 1
      : T.columns;
  const cols = groups ? Math.max(1, Math.min(wanted, groups.length)) : wanted;
  const columns = groups ? groupColumns(groups, cols) : rowColumns(rows, cols);
  const lastLine = Math.max(0, ...columns.map((c) => c[c.length - 1]?.at ?? 0));

  // Rows close up only as far as the column needs; the text then fills the
  // row it has instead of shrinking with the gap, never below `minFontSize`.
  const avail = T.bottomY - T.firstRowCenterY;
  const needed = lastLine * T.rowHeight;
  const rowHeight = needed > avail ? (T.rowHeight * avail) / needed : T.rowHeight;
  const colScale = cols === 3 ? T.threeColScale : cols === 2 ? T.twoColScale : 1;
  const fitText = (base: number) => Math.max(T.minFontSize, Math.min(base * colScale, rowHeight * 0.75));
  const logoSize = Math.min(T.logoSize * colScale, rowHeight * 0.9);
  const fsName = fitText(T.fontSizeName);
  const fsStat = fitText(T.fontSizeStat);
  const fsRank = fitText(T.fontSizeRank);

  // Remap a full-width x anchor into column `c` (0 = right-hand column, RTL).
  const span = Math.max(1, T.spanRight - T.spanLeft);
  const colWidth = (span - T.columnGap * (cols - 1)) / cols;
  // Column 0 is the right-hand one (RTL), then each next column sits further left.
  const xIn = (x: number, c: number) => {
    if (cols === 1) return x;
    const start = T.spanRight - colWidth - c * (colWidth + T.columnGap);
    return start + ((x - T.spanLeft) / span) * colWidth;
  };

  return (
    <div
      ref={ref}
      style={{
        position: "relative",
        width: L.width,
        height: L.height,
        overflow: "hidden",
        background: "#2b1a45",
        fontFamily: POSTER_FONT,
      }}
    >
      {templateSrc && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={templateSrc}
          alt=""
          width={L.width}
          height={L.height}
          style={{ position: "absolute", inset: 0, width: L.width, height: L.height, objectFit: "cover" }}
        />
      )}

      {/* Mask over the outdated rows, reconstructing the panel interior. */}
      <div
        style={{
          position: "absolute",
          left: L.mask.x,
          top: L.mask.y,
          width: L.mask.w,
          height: L.mask.h,
          background: L.mask.color,
          opacity: L.mask.opacity,
          borderRadius: L.mask.radius, display: L.mask.show ? "block" : "none",
        }}
      />

      {/* Optional static-text overlays (off by default; template keeps them). */}
      {L.heading.show && (
        <div style={{ ...centered(L.heading.x, L.heading.y), direction: "rtl", color: L.heading.color, fontSize: L.heading.fontSize, fontWeight: 900 }}>
          {L.heading.text}
        </div>
      )}
      {L.seasonLabel.show && (
        <div style={{ ...centered(L.seasonLabel.x, L.seasonLabel.y), direction: "rtl", color: L.seasonLabel.color, fontSize: L.seasonLabel.fontSize, fontWeight: 700 }}>
          {L.seasonLabel.text}
        </div>
      )}
      {L.updatedLabel.show && L.updatedLabel.text && (
        <div style={{ ...centered(L.updatedLabel.x, L.updatedLabel.y), direction: "rtl", color: L.updatedLabel.color, fontSize: L.updatedLabel.fontSize, fontWeight: 700 }}>
          {L.updatedLabel.text}
        </div>
      )}
      {L.columnHeaders.show &&
        Array.from({ length: cols }, (_, c) => {
          const hs = { direction: "rtl" as const, color: L.columnHeaders.color, fontSize: L.columnHeaders.fontSize * colScale, fontWeight: 700 };
          return (
            <div key={"ch" + c}>
              <div style={{ ...centered(xIn(T.pointsX, c), L.columnHeaders.y), ...hs }}>نقاط</div>
              <div style={{ ...centered(xIn(T.winsX, c), L.columnHeaders.y), ...hs }}>فوز</div>
              <div style={{ ...centered(xIn(T.playedX, c), L.columnHeaders.y), ...hs }}>لعب</div>
            </div>
          );
        })}

      {/* Rows, column by column; a group stage puts its group's name above it. */}
      {columns.map((lines, c) =>
        lines.map((line, j) => {
          const y = T.firstRowCenterY + line.at * rowHeight;
          if ("title" in line)
            return (
              <div key={"g" + line.title}>
                {/* The group's frame: from above its title to below its last team. */}
                <div
                  style={{
                    position: "absolute",
                    left: xIn(T.spanLeft, c) - GROUP_PAD,
                    top: y - rowHeight * 0.6,
                    width: xIn(T.spanRight, c) - xIn(T.spanLeft, c) + 2 * GROUP_PAD,
                    height: rowHeight * (line.size + 1.2),
                    boxSizing: "border-box",
                    border: `2px solid ${L.columnHeaders.color}`,
                    borderRadius: 18,
                    opacity: 0.6,
                  }}
                />
                <div
                  style={{ position: "absolute", top: y, right: L.width - xIn(T.rankX, c) - fsRank / 2, transform: "translateY(-50%)", direction: "rtl", whiteSpace: "nowrap", color: L.columnHeaders.color, fontSize: fsName * 1.1, fontWeight: 800 }}
                >
                  {line.title}
                </div>
              </div>
            );
          const r = line.row;
          // In a group, the top two go through; the league zones would paint a group of 4 all green.
          const zc = groups ? (r.rank <= 2 ? L.zones.topColor : L.zones.midColor) : zoneColor(r.rank, total, L.zones);
          const logo = logoOverrides[r.teamId] || r.logo;
          const logoX = xIn(T.logoCenterX, c);
          const nameRight = L.width - xIn(T.nameRightX, c);
          const nameMax = Math.max(60, colWidth * 0.52);
          return (
            <div key={r.teamId || `${c}-${j}`}>
              <div style={{ ...centered(xIn(T.rankX, c), y), color: zc, fontSize: fsRank, fontWeight: 800 }}>{r.rank}</div>

              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logo}
                  alt=""
                  width={logoSize}
                  height={logoSize}
                  style={{ position: "absolute", left: logoX, top: y, transform: "translate(-50%, -50%)", width: logoSize, height: logoSize, borderRadius: "50%", objectFit: "cover" }}
                />
              ) : (
                <div
                  style={{ position: "absolute", left: logoX, top: y, transform: "translate(-50%, -50%)", width: logoSize, height: logoSize, borderRadius: "50%", background: "#4b3a6e", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: logoSize * 0.42, fontWeight: 800 }}
                >
                  {(r.nameOriginal || "?").trim().charAt(0).toUpperCase()}
                </div>
              )}

              <div
                style={{ position: "absolute", top: y, right: nameRight, transform: "translateY(-50%)", direction: "rtl", textAlign: "right", color: T.nameColor, fontSize: fsName, fontWeight: 700, whiteSpace: "nowrap", maxWidth: nameMax, overflow: "hidden", textOverflow: "ellipsis" }}
              >
                {r.nameAr}
              </div>

              <div style={{ ...centered(xIn(T.playedX, c), y), color: "#ffffff", fontSize: fsStat, fontWeight: 800 }}>{r.played}</div>
              <div style={{ ...centered(xIn(T.winsX, c), y), color: "#ffffff", fontSize: fsStat, fontWeight: 800 }}>{r.wins}</div>
              <div style={{ ...centered(xIn(T.pointsX, c), y), color: zc, fontSize: fsStat, fontWeight: 800 }}>{r.points}</div>
            </div>
          );
        })
      )}
    </div>
  );
});

export default Poster;

// `at` is the line's place in its column, in rows; groups sit half a row apart.
type Line = { title: string; size: number; at: number } | { row: TeamRow; at: number };
const GROUP_GAP = 0.5;
const GROUP_PAD = 12; // the frame's reach past the row's ends

/** The table's groups in order, or null for a league table. */
function groupsOf(rows: TeamRow[]): Array<{ title: string; rows: TeamRow[] }> | null {
  if (!rows.some((r) => r.group)) return null;
  const out: Array<{ title: string; rows: TeamRow[] }> = [];
  for (const r of rows) {
    const title = r.group ?? "";
    if (out[out.length - 1]?.title !== title) out.push({ title, rows: [] });
    out[out.length - 1].rows.push(r);
  }
  return out;
}

/** Whole groups per column, each under its title line. */
function groupColumns(groups: Array<{ title: string; rows: TeamRow[] }>, cols: number): Line[][] {
  const per = Math.ceil(groups.length / cols);
  return Array.from({ length: cols }, (_, c) => {
    const lines: Line[] = [];
    for (const g of groups.slice(c * per, (c + 1) * per)) {
      const at = lines.length ? lines[lines.length - 1].at + 1 + GROUP_GAP : 0;
      lines.push({ title: g.title, size: g.rows.length, at });
      g.rows.forEach((row, i) => lines.push({ row, at: at + 1 + i }));
    }
    return lines;
  });
}

/** A league table cut into equal columns, top to bottom. */
function rowColumns(rows: TeamRow[], cols: number): Line[][] {
  const per = Math.max(1, Math.ceil(rows.length / cols));
  return Array.from({ length: cols }, (_, c) => rows.slice(c * per, (c + 1) * per).map((row, i) => ({ row, at: i })));
}

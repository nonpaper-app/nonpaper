import { LineCapStyle, clip, endPath, popGraphicsState, pushGraphicsState, rectangle, rgb } from "pdf-lib";
import { strokePath, type Shot } from "../storyboard/types";
import { drawLine, grey, ink, lineWidth, loadFonts, newPdf, paperSize, text, wrap, type Paper } from "./pdf";
import { allScenes, type ExportSource } from "./source";

export interface StoryboardLabels {
  shot: (n: number) => string;
  size: (s: Shot["size"]) => string;
  move: (m: Shot["move"]) => string;
}

/** Photos of any format become a JPEG through a canvas, so pdf-lib can embed them. */
async function jpeg(dataUrl: string): Promise<Uint8Array> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const c = document.createElement("canvas");
  const scale = Math.min(1, 1600 / img.naturalWidth);
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), "image/jpeg", 0.85));
  return new Uint8Array(await blob.arrayBuffer());
}

/** Storyboard sheets: landscape, three shots across and two down, the scene heading on top. */
export async function storyboardPdf(src: ExportSource, paper: Paper, labels: StoryboardLabels): Promise<Uint8Array> {
  const [H, W] = paperSize[paper]; // landscape
  const doc = await newPdf(src.title, src.author, src.language);
  const fonts = await loadFonts(doc, "courier");
  const margin = 36;
  const gapX = 18;
  const cols = 3;
  const rows = 2;
  const cellW = (W - 2 * margin - (cols - 1) * gapX) / cols;
  const frameH = (cellW * 9) / 16;
  const headerH = 34;
  const cellH = (H - 2 * margin - headerH) / rows;

  let pageNo = 0;
  for (const scene of allScenes(src)) {
    const shots = src.storyboards[scene.id] ?? [];
    for (let i = 0; i < shots.length; i += cols * rows) {
      const page = doc.addPage([W, H]);
      pageNo++;
      drawLine(page, text(scene.title.toUpperCase(), { bold: true }), margin, H - margin - 12, fonts, 12);
      const right = `${src.title} · ${pageNo}`;
      drawLine(page, text(right), W - margin - lineWidth(text(right), fonts, 9), H - margin - 11, fonts, 9, { color: grey });

      for (const [k, shot] of shots.slice(i, i + cols * rows).entries()) {
        const n = i + k + 1;
        const cx = margin + (k % cols) * (cellW + gapX);
        const top = H - margin - headerH - Math.floor(k / cols) * cellH;
        const info = text(`${labels.shot(n)}  ${labels.size(shot.size)} · ${labels.move(shot.move)}`, { bold: true });
        drawLine(page, info, cx, top - 9, fonts, 8.5);
        const secs = text(`${shot.seconds}″`);
        drawLine(page, secs, cx + cellW - lineWidth(secs, fonts, 8.5), top - 9, fonts, 8.5);

        const fy = top - 16 - frameH; // bottom of the frame
        page.drawRectangle({ x: cx, y: fy, width: cellW, height: frameH, color: rgb(1, 1, 1) });
        // Everything inside the frame is clipped to it, as on screen.
        page.pushOperators(pushGraphicsState(), rectangle(cx, fy, cellW, frameH), clip(), endPath());
        if (shot.photo) {
          try {
            const img = await doc.embedJpg(await jpeg(shot.photo));
            const s = Math.max(cellW / img.width, frameH / img.height);
            const iw = img.width * s;
            const ih = img.height * s;
            page.drawImage(img, { x: cx + (cellW - iw) / 2, y: fy + (frameH - ih) / 2, width: iw, height: ih, opacity: shot.strokes.length ? 0.55 : 1 });
          } catch {
            /* an unreadable photo leaves the frame empty */
          }
        }
        const scale = cellW / 160;
        for (const st of shot.strokes)
          page.drawSvgPath(strokePath(st), {
            x: cx,
            y: fy + frameH,
            scale,
            borderColor: ink,
            borderWidth: 0.9,
            borderLineCap: LineCapStyle.Round,
          });
        page.pushOperators(popGraphicsState());
        page.drawRectangle({ x: cx, y: fy, width: cellW, height: frameH, borderColor: ink, borderWidth: 0.8 });

        wrap(text(shot.text), cellW, fonts, 9)
          .slice(0, 6)
          .forEach((l, li) => drawLine(page, l, cx, fy - 13 - li * 11, fonts, 9));
      }
    }
  }
  if (!pageNo) doc.addPage([W, H]);
  return doc.save();
}

import { Resvg } from "@resvg/resvg-js";

export function renderSvgToPng(svg: string, displayWidth: number, scale = 2): Buffer {
  const resvg = new Resvg(svg, {
    fitTo: {
      mode: "width",
      value: Math.round(displayWidth * scale),
    },
    font: {
      loadSystemFonts: true,
    },
  });
  const pngData = resvg.render();
  return Buffer.from(pngData.asPng());
}

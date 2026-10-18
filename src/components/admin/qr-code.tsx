import qrcode from "qrcode-generator";

/**
 * Renders a QR code as inline SVG on the server, so the generator never ships
 * to the browser and the secret is never handed to a third-party image service.
 *
 * Colours are fixed black-on-white rather than themed: scanners rely on that
 * contrast and several fail on inverted codes, so this stays light even in
 * dark mode. The white quiet zone around the edge is part of the spec — it is
 * what lets a camera find the code — so the padding is not decorative.
 */
export function QrCode({
  value,
  size = 208,
  label,
}: {
  value: string;
  size?: number;
  label?: string;
}) {
  // "M" recovers ~15% of damage, the level authenticator QR codes normally
  // use. Type 0 lets the library pick the smallest version that fits.
  const qr = qrcode(0, "M");
  qr.addData(value);
  qr.make();

  const count = qr.getModuleCount();
  const quiet = 4; // modules of blank margin required by the spec
  const span = count + quiet * 2;

  // One path for every dark module beats one <rect> each: far less markup for
  // the ~1,000 modules an otpauth URI needs.
  let d = "";
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) {
        d += `M${col + quiet} ${row + quiet}h1v1h-1z`;
      }
    }
  }

  return (
    <svg
      viewBox={`0 0 ${span} ${span}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label ?? "QR code"}
      className="rounded-xl"
    >
      <rect width={span} height={span} fill="#ffffff" />
      <path d={d} fill="#000000" />
    </svg>
  );
}

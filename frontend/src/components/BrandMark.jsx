export default function BrandMark({ size = 28, inverted = true }) {
  const bg = inverted ? "#f3f7f6" : "#0b4a52";
  const stroke = inverted ? "#0b4a52" : "#f3f7f6";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="7" fill={bg} />
      <path d="M16 8.5V23.5M8.5 16H23.5" stroke={stroke} strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const base = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export function SearchIcon(props: IconProps) {
  return <svg {...base} {...props}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;
}
export function OrbitIcon(props: IconProps) {
  return <svg {...base} {...props}><circle cx="12" cy="12" r="3" /><path d="M3.6 9.2c1.2-3.7 4.5-6.3 8.4-6.3 4.8 0 8.7 3.8 8.7 8.6" /><path d="m18.2 8.2 2.6 3.3 2.1-3.7" /><path d="M20.4 14.8c-1.2 3.7-4.5 6.3-8.4 6.3-4.8 0-8.7-3.8-8.7-8.6" /><path d="m5.8 15.8-2.6-3.3-2.1 3.7" /></svg>;
}
export function RouteIcon(props: IconProps) {
  return <svg {...base} {...props}><circle cx="6" cy="19" r="2" /><circle cx="18" cy="5" r="2" /><path d="M8 19h3a3 3 0 0 0 3-3V8a3 3 0 0 1 3-3" /></svg>;
}
export function BookIcon(props: IconProps) {
  return <svg {...base} {...props}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></svg>;
}
export function SparkIcon(props: IconProps) {
  return <svg {...base} {...props}><path d="m12 3 1.3 4.2L17 9l-3.7 1.8L12 15l-1.3-4.2L7 9l3.7-1.8L12 3Z" /><path d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z" /></svg>;
}
export function ChatIcon(props: IconProps) {
  return <svg {...base} {...props}><path d="M21 12a8 8 0 0 1-8 8H6l-4 2 1.4-4.2A9 9 0 1 1 21 12Z" /><path d="M8 11h.01M12 11h.01M16 11h.01" /></svg>;
}
export function ChevronIcon(props: IconProps) {
  return <svg {...base} {...props}><path d="m9 18 6-6-6-6" /></svg>;
}
export function CloseIcon(props: IconProps) {
  return <svg {...base} {...props}><path d="M18 6 6 18M6 6l12 12" /></svg>;
}
export function ArrowIcon(props: IconProps) {
  return <svg {...base} {...props}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
}

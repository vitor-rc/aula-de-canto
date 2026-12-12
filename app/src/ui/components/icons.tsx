import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...props }: IconProps) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none"
      aria-hidden="true" focusable="false" {...props}
    >
      {children}
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return <Icon {...props}><path d="M8 5.5v13l10-6.5-10-6.5Z" fill="currentColor" /></Icon>;
}
export function StopIcon(props: IconProps) {
  return <Icon {...props}><rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor" /></Icon>;
}
export function RepeatIcon(props: IconProps) {
  return <Icon {...props}><path d="M4 9a5 5 0 0 1 5-5h7l-2.5-2.5M20 15a5 5 0 0 1-5 5H8l2.5 2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><path d="M19 4v4h-4M5 20v-4h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></Icon>;
}
export function CheckIcon(props: IconProps) {
  return <Icon {...props}><path d="m5 12.5 4.2 4.2L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></Icon>;
}
export function ChevronRightIcon(props: IconProps) {
  return <Icon {...props}><path d="m9 5 7 7-7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></Icon>;
}
export function ChevronLeftIcon(props: IconProps) {
  return <Icon {...props}><path d="m15 5-7 7 7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></Icon>;
}
export function ChevronUpIcon(props: IconProps) {
  return <Icon {...props}><path d="m5 15 7-7 7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></Icon>;
}
export function ChevronDownIcon(props: IconProps) {
  return <Icon {...props}><path d="m5 9 7 7 7-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></Icon>;
}
export function VolumeIcon(props: IconProps) {
  return <Icon {...props}><path d="M4 10v4h3l4 3V7L7 10H4Z" fill="currentColor" /><path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a8 8 0 0 1 0 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></Icon>;
}
export function InfoIcon(props: IconProps) {
  return <Icon {...props}><circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" /><path d="M12 10.5v5M12 7.7v.1" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></Icon>;
}
export function MusicMarkIcon(props: IconProps) {
  return <Icon {...props}><path d="M9 17V6l8-2v11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /><ellipse cx="6.8" cy="17.2" rx="2.6" ry="2" fill="currentColor" /><ellipse cx="14.8" cy="15.2" rx="2.6" ry="2" fill="currentColor" /></Icon>;
}
export function ArrowRightIcon(props: IconProps) {
  return <Icon {...props}><path d="M4 12h15m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></Icon>;
}

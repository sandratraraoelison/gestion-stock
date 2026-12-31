import { Boxes } from 'lucide-react';

export function Logo({ size = 'md', showText = true }: { size?: 'sm' | 'md' | 'lg'; showText?: boolean }) {
  const box = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-9 w-9';
  const icon = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';
  const text = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';
  return (
    <div className="flex items-center gap-2.5">
      <span className={`flex ${box} items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm shadow-brand-600/30`}>
        <Boxes className={icon} aria-hidden />
      </span>
      {showText ? (
        <span className={`${text} font-bold tracking-tight text-slate-900`}>
          Duka<span className="text-brand-600">.</span>
        </span>
      ) : null}
    </div>
  );
}

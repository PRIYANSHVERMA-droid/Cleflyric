import { memo } from 'react';
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider';

interface VolumeGlassSliderProps {
  value: number;
  color: string;
  onChange: (val: number) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Memoized wrapper around the WebGL2 RangeSlider so unrelated parent renders
 * (lyrics, progress ticks, UI state) never trigger redundant GPU repaints.
 */
export const VolumeGlassSlider = memo(function VolumeGlassSlider({
  value,
  color,
  onChange,
  onDragStart,
  onDragEnd,
  disabled = false,
  className = '',
}: VolumeGlassSliderProps) {
  return (
    <div
      className={`flex items-center ${disabled ? 'pointer-events-none opacity-40' : ''} ${className}`}
      onPointerDown={onDragStart}
      onPointerUp={onDragEnd}
      onBlur={onDragEnd}
    >
      <RangeSlider
        value={value}
        onChange={onChange}
        min={0}
        max={100}
        step={1}
        label=""
        showValue={false}
        theme="dark"
        size="sm"
        color={color}
      />
    </div>
  );
});

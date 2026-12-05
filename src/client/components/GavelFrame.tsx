import { GAVEL } from '../lib/art';

type Props = {
  className?: string;
};

/**
 * The gavel sprite sheet is three frames wide (3 × 384 × 336). An <img> would
 * squeeze all three into the box, so clip to the first frame.
 */
export function GavelFrame({ className = '' }: Props) {
  return (
    <span className={`gavelframe ${className}`.trim()} aria-hidden="true">
      <img className="gavelframe__img" src={GAVEL} alt="" draggable={false} />
    </span>
  );
}

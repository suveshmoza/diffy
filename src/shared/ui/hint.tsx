import type { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { useRef, type ComponentProps, type ReactElement } from 'react';

import { useOverlayPortal } from '@/shared/overlay-portal-context';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

const dismissByPopup = new WeakMap<HTMLElement, () => void>();

export function dismissOpenTooltip(container: HTMLElement | null): boolean {
  const popup = container?.ownerDocument.querySelector<HTMLElement>(
    '[data-slot="tooltip-content"][data-overlay-tooltip][data-open]',
  );
  const dismiss = popup && dismissByPopup.get(popup);
  if (!dismiss) return false;

  dismiss();
  return true;
}

export function Hint({
  children,
  content,
  side,
}: {
  children: ReactElement;
  content: string | undefined;
  side?: ComponentProps<typeof TooltipContent>['side'];
}) {
  const actionsRef = useRef<TooltipPrimitive.Root.Actions>(null);
  const overlay = useOverlayPortal();
  if (!content) return children;

  return (
    <Tooltip actionsRef={actionsRef}>
      <TooltipTrigger render={children} />
      <TooltipContent
        side={side}
        style={overlay?.themeStyle}
        data-overlay-tooltip={overlay ? '' : undefined}
        ref={(popup) => {
          if (popup && overlay) dismissByPopup.set(popup, () => actionsRef.current?.close());
        }}
      >
        {content}
      </TooltipContent>
    </Tooltip>
  );
}

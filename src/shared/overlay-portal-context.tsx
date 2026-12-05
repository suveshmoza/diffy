import { createContext, useContext, useMemo, type CSSProperties, type ReactNode } from 'react';

type OverlayPortal = {
  container: HTMLElement | null;
  themeStyle?: CSSProperties;
};

const OverlayPortalContext = createContext<OverlayPortal | null>(null);

/** Portals overlay UI (popovers, dialogs) into the modal so theme tokens apply. */
export function OverlayPortalProvider({
  container,
  themeStyle,
  children,
}: OverlayPortal & { children: ReactNode }) {
  const value = useMemo(() => {
    const tokens = themeStyle as (CSSProperties & Record<string, string>) | undefined;
    const tooltipStyle = {
      '--background': tokens?.['--background'],
      '--foreground': tokens?.['--foreground'],
    } as CSSProperties;

    return { container, themeStyle: tooltipStyle };
  }, [container, themeStyle]);
  return <OverlayPortalContext.Provider value={value}>{children}</OverlayPortalContext.Provider>;
}

export function useOverlayPortal(): OverlayPortal | null {
  return useContext(OverlayPortalContext);
}

export function useOverlayPortalContainer(): HTMLElement | null {
  return useOverlayPortal()?.container ?? null;
}

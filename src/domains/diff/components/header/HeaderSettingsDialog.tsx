import { Dialog } from '@base-ui/react/dialog';
import { Tabs } from '@base-ui/react/tabs';
import { IconCode, IconGearFill, IconImage, IconThemes, IconType, IconX } from '@pierre/icons';
import { useSyncExternalStore } from 'react';

import type { CodeViewDisplayPrefs } from '@/domains/diff/prefs/display-prefs';
import type { FileCollapsePrefs } from '@/domains/diff/prefs/file-collapse-prefs';
import { useOverlayPortalContainer } from '@/shared/overlay-portal-context';
import { Button } from '@/shared/ui/button';
import { Hint } from '@/shared/ui/hint';

import {
  DiffDisplaySettings,
  FontDisplaySettings,
  ImageDisplaySettings,
} from './DisplaySettingsPanel';
import { FileCollapseSettings } from './FileCollapseSettings';
import { ThemeSettings } from './ThemeSettings';

const SETTINGS_TABS = [
  { value: 'theme', label: 'Theme', Icon: IconThemes },
  { value: 'diff', label: 'Diff display', Icon: IconCode },
  { value: 'fonts', label: 'Fonts', Icon: IconType },
  { value: 'images', label: 'Images', Icon: IconImage },
] as const;

const COMPACT_LAYOUT = '(width < 36rem)';

function subscribeToCompactLayout(onChange: () => void) {
  const media = window.matchMedia(COMPACT_LAYOUT);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

type HeaderSettingsDialogProps = {
  displayPrefs: CodeViewDisplayPrefs;
  onDisplayPrefsChange: (partial: Partial<CodeViewDisplayPrefs>) => void;
  collapsePrefs: FileCollapsePrefs | null;
  onSaveCollapsePrefs: (prefs: FileCollapsePrefs) => Promise<void>;
};

export function HeaderSettingsDialog({
  displayPrefs,
  onDisplayPrefsChange,
  collapsePrefs,
  onSaveCollapsePrefs,
}: HeaderSettingsDialogProps) {
  const portal = useOverlayPortalContainer();
  const compact = useSyncExternalStore(
    subscribeToCompactLayout,
    () => window.matchMedia(COMPACT_LAYOUT).matches,
    () => false,
  );
  const displayProps = { displayPrefs, onChange: onDisplayPrefsChange };

  return (
    <Dialog.Root>
      <Hint
        content='Settings'
        side='bottom'
      >
        <Dialog.Trigger
          render={
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
            />
          }
          aria-label='Settings'
        >
          <IconGearFill aria-hidden='true' />
        </Dialog.Trigger>
      </Hint>
      <Dialog.Portal container={portal ?? undefined}>
        <Dialog.Backdrop className='fixed inset-0 z-2147483647 bg-black/55' />
        <Dialog.Viewport className='pointer-events-none fixed inset-0 z-2147483647 grid grid-rows-[minmax(0,1fr)] place-items-center p-2 min-[36rem]:p-4'>
          <Dialog.Popup
            data-diff-settings
            aria-modal='true'
            className='pointer-events-auto relative flex h-[30rem] max-h-full w-full max-w-[46rem] min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-border/80 bg-popover font-sans text-popover-foreground shadow-xl outline-none [--gprv-settings-muted:color-mix(in_srgb,var(--muted-foreground)_75%,var(--popover-foreground))]'
          >
            <header className='flex shrink-0 items-center justify-between gap-3 px-4 py-2.5 min-[36rem]:pointer-events-none min-[36rem]:absolute min-[36rem]:inset-x-0 min-[36rem]:top-0 min-[36rem]:z-20 min-[36rem]:px-5 min-[36rem]:py-3.5'>
              <Dialog.Title className='text-sm font-semibold tracking-tight'>Settings</Dialog.Title>
              <Dialog.Close
                render={
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon-sm'
                  />
                }
                aria-label='Close settings'
                className='pointer-events-auto text-[color:var(--gprv-settings-muted)]'
              >
                <IconX aria-hidden='true' />
              </Dialog.Close>
            </header>

            <Tabs.Root
              defaultValue='theme'
              orientation={compact ? 'horizontal' : 'vertical'}
              className='flex min-h-0 min-w-0 flex-1 flex-col min-[36rem]:grid min-[36rem]:grid-cols-[10rem_minmax(0,1fr)] min-[36rem]:grid-rows-[minmax(0,1fr)]'
            >
              <Tabs.List
                aria-label='Settings categories'
                className='flex shrink-0 gap-1 overflow-x-auto border-b border-border/70 px-2.5 pb-2 min-[36rem]:flex-col min-[36rem]:overflow-x-hidden min-[36rem]:overflow-y-auto min-[36rem]:border-e min-[36rem]:border-b-0 min-[36rem]:bg-muted/28 min-[36rem]:pt-15'
              >
                {SETTINGS_TABS.map(({ value, label, Icon }) => (
                  <Tabs.Tab
                    key={value}
                    value={value}
                    className='inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-xs font-medium whitespace-nowrap text-[color:var(--gprv-settings-muted)] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-selected:bg-primary/12 aria-selected:text-foreground aria-[selected=false]:hover:bg-muted aria-[selected=false]:hover:text-foreground min-[36rem]:pe-2.5 min-[36rem]:ps-3.5 min-[36rem]:text-sm'
                  >
                    <Icon
                      aria-hidden='true'
                      className='size-4 shrink-0 [[aria-selected=true]>&]:text-primary max-[35.99rem]:hidden'
                    />
                    {label}
                  </Tabs.Tab>
                ))}
              </Tabs.List>
              {SETTINGS_TABS.map(({ value, label }) => (
                <Tabs.Panel
                  key={value}
                  value={value}
                  className='group/settings-section min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain scroll-pt-14 outline-offset-[-2px] [scrollbar-gutter:stable]'
                  onScroll={({ currentTarget }) => {
                    currentTarget.toggleAttribute('data-scrolled', currentTarget.scrollTop > 0);
                  }}
                >
                  <h2 className='sticky top-0 z-10 flex min-h-14 items-center px-4 text-xl leading-tight font-semibold tracking-tight group-data-scrolled/settings-section:bg-popover/80 group-data-scrolled/settings-section:backdrop-blur-md min-[36rem]:ps-6 min-[36rem]:pe-14'>
                    {label}
                  </h2>
                  <div className='px-4 py-4 min-[36rem]:px-6'>
                    {value === 'theme' && <ThemeSettings />}
                    {value === 'diff' && <DiffDisplaySettings {...displayProps} />}
                    {value === 'diff' && collapsePrefs && (
                      <FileCollapseSettings
                        prefs={collapsePrefs}
                        onSave={onSaveCollapsePrefs}
                      />
                    )}
                    {value === 'fonts' && <FontDisplaySettings {...displayProps} />}
                    {value === 'images' && <ImageDisplaySettings {...displayProps} />}
                  </div>
                </Tabs.Panel>
              ))}
            </Tabs.Root>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

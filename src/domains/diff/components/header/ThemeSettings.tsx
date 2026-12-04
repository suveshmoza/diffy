import { MultiFileDiff } from '@pierre/diffs/react';
import { IconColorAuto, IconColorDark, IconColorLight } from '@pierre/icons';
import type { ColorMode } from '@pierre/theming';
import { useMemo } from 'react';

import { diffyThemeCatalog } from '@/domains/theming/model/theme-catalog';
import { useDiffThemeProps } from '@/domains/theming/providers/useDiffThemeProps';
import { useThemeSelection } from '@/domains/theming/providers/useThemeSelection';
import { Button } from '@/shared/ui/button';
import { SegmentedControl, type SegmentOption } from '@/shared/ui/segmented-control';

import { SettingsRow, SettingsSelect } from './SettingsRow';

const COLOR_MODES: readonly SegmentOption<ColorMode>[] = [
  { value: 'system', label: 'Auto', icon: <IconColorAuto /> },
  { value: 'light', label: 'Light', icon: <IconColorLight /> },
  { value: 'dark', label: 'Dark', icon: <IconColorDark /> },
];

const LIGHT_THEMES = diffyThemeCatalog
  .getThemes({ colorScheme: 'light' })
  .map(({ name, displayName }) => ({ value: name, label: displayName ?? name }));
const DARK_THEMES = diffyThemeCatalog
  .getThemes({ colorScheme: 'dark' })
  .map(({ name, displayName }) => ({ value: name, label: displayName ?? name }));

const PREVIEW_OLD = {
  name: 'format-title.ts',
  contents: 'export function formatTitle(title: string) {\n  return title.trim();\n}\n',
};
const PREVIEW_NEW = {
  name: 'format-title.ts',
  contents:
    'export function formatTitle(title: string) {\n  const clean = title.trim();\n  return clean.replace(/\\s+/g, " ");\n}\n',
};

function ThemePreview() {
  const { theme, themeType } = useDiffThemeProps();
  const options = useMemo(
    () => ({
      theme,
      themeType,
      diffStyle: 'unified' as const,
      overflow: 'wrap' as const,
      disableFileHeader: true,
    }),
    [theme, themeType],
  );

  return (
    <figure className='min-w-0 overflow-hidden rounded-xl border border-border/75'>
      <figcaption className='flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-border/75 bg-muted/35 px-3.5 py-2.5 text-xs'>
        <span className='font-medium'>Diff preview</span>
        <code className='text-[color:var(--gprv-settings-muted)]'>{PREVIEW_NEW.name}</code>
      </figcaption>
      <MultiFileDiff
        oldFile={PREVIEW_OLD}
        newFile={PREVIEW_NEW}
        options={options}
        disableWorkerPool
        className='block min-w-0 [--diffs-font-size:12px] [--diffs-line-height:20px]'
      />
    </figure>
  );
}

export function ThemeSettings() {
  const {
    colorMode,
    lightThemeName,
    darkThemeName,
    setColorMode,
    setLightThemeName,
    setDarkThemeName,
    pickTheme,
  } = useThemeSelection();
  const { defaultLightThemeName, defaultDarkThemeName } = diffyThemeCatalog;
  const themesAreCustom =
    lightThemeName !== defaultLightThemeName || darkThemeName !== defaultDarkThemeName;

  return (
    <div className='grid min-w-0 gap-5'>
      <div className='grid min-w-0 gap-3'>
        <SettingsRow
          label='Color mode'
          description='Auto follows your system appearance.'
        >
          <SegmentedControl
            ariaLabel='Color mode'
            options={COLOR_MODES}
            value={colorMode}
            onChange={setColorMode}
          />
        </SettingsRow>
        <div className='grid min-w-0 grid-cols-1 gap-3 min-[36rem]:grid-cols-2 min-[36rem]:gap-4'>
          <SettingsSelect
            label='Light theme'
            options={LIGHT_THEMES}
            value={lightThemeName}
            onValueChange={(themeName) => pickTheme('light', themeName)}
            stacked
          />
          <SettingsSelect
            label='Dark theme'
            options={DARK_THEMES}
            value={darkThemeName}
            onValueChange={(themeName) => pickTheme('dark', themeName)}
            stacked
          />
        </div>
      </div>
      <ThemePreview />
      {themesAreCustom ? (
        <Button
          type='button'
          variant='ghost'
          size='sm'
          className='justify-self-start text-[color:var(--gprv-settings-muted)]'
          onClick={() => {
            setLightThemeName(defaultLightThemeName);
            setDarkThemeName(defaultDarkThemeName);
          }}
        >
          Reset to default themes
        </Button>
      ) : null}
    </div>
  );
}

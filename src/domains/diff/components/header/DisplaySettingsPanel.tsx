import type { DiffIndicators } from '@pierre/diffs';
import { IconCodeStyleBars, IconEyeSlash, IconSymbolDiffstat } from '@pierre/icons';
import { useId, useState, type KeyboardEvent } from 'react';

import type { CodeViewDisplayPrefs, ImageCompareMode } from '@/domains/diff/prefs/display-prefs';
import {
  CODE_FONT_FEATURE_OPTIONS,
  CODE_FONT_OPTIONS,
  MAX_CODE_FONT_SIZE,
  MAX_CODE_LINE_HEIGHT,
  MIN_CODE_FONT_SIZE,
  MIN_CODE_LINE_HEIGHT,
  normalizeCodeFontSize,
  normalizeCodeLineHeight,
  sanitizeFontFamilyName,
  sanitizeFontFeatures,
  TREE_FONT_OPTIONS,
  type CodeFontFeaturesPreset,
  type CodeFontPreset,
  type TreeFontPreset,
} from '@/domains/diff/prefs/font-prefs';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { SegmentedControl, type SegmentOption } from '@/shared/ui/segmented-control';

import { SettingsGroup, SettingsRow, SettingsSelect } from './SettingsRow';
import { SettingsSwitch } from './SettingsSwitch';

const DIFF_INDICATOR_OPTIONS: readonly SegmentOption<DiffIndicators>[] = [
  {
    value: 'classic',
    label: 'Classic',
    icon: <IconSymbolDiffstat />,
  },
  {
    value: 'bars',
    label: 'Bars',
    icon: <IconCodeStyleBars />,
  },
  {
    value: 'none',
    label: 'None',
    icon: <IconEyeSlash />,
  },
];

const IMAGE_COMPARE_MODE_OPTIONS: readonly SegmentOption<ImageCompareMode>[] = [
  { value: '2up', label: '2-up' },
  { value: 'swipe', label: 'Swipe' },
  { value: 'onion', label: 'Onion' },
];

type DisplaySettingsProps = {
  displayPrefs: CodeViewDisplayPrefs;
  onChange: (partial: Partial<CodeViewDisplayPrefs>) => void;
};

export function DiffDisplaySettings({ displayPrefs, onChange }: DisplaySettingsProps) {
  return (
    <SettingsGroup>
      <SettingsRow label='Diff indicators'>
        <SegmentedControl
          ariaLabel='Diff indicators'
          options={DIFF_INDICATOR_OPTIONS}
          value={displayPrefs.diffIndicators}
          onChange={(diffIndicators) => onChange({ diffIndicators })}
          showLabels={false}
        />
      </SettingsRow>

      <SettingsRow label='Line numbers'>
        <SettingsSwitch
          label='Line numbers'
          checked={!displayPrefs.disableLineNumbers}
          onChange={(show) => onChange({ disableLineNumbers: !show })}
        />
      </SettingsRow>

      <SettingsRow
        label='Word wrap'
        description='Wrap long lines within the diff pane.'
      >
        <SettingsSwitch
          label='Word wrap'
          checked={displayPrefs.overflow === 'wrap'}
          onChange={(wrap) => onChange({ overflow: wrap ? 'wrap' : 'scroll' })}
        />
      </SettingsRow>
    </SettingsGroup>
  );
}

export function ImageDisplaySettings({ displayPrefs, onChange }: DisplaySettingsProps) {
  return (
    <SettingsGroup>
      <SettingsRow label='Compare mode'>
        <SegmentedControl
          ariaLabel='Default image comparison mode'
          options={IMAGE_COMPARE_MODE_OPTIONS}
          value={displayPrefs.imageCompareMode}
          onChange={(imageCompareMode) => onChange({ imageCompareMode })}
        />
      </SettingsRow>
      <SettingsRow
        label='Checkerboard'
        description='Show a patterned background behind transparent images.'
      >
        <SettingsSwitch
          label='Image transparency checkerboard'
          checked={displayPrefs.imageCheckerboard}
          onChange={(imageCheckerboard) => onChange({ imageCheckerboard })}
        />
      </SettingsRow>
    </SettingsGroup>
  );
}

export function FontDisplaySettings({ displayPrefs, onChange }: DisplaySettingsProps) {
  const id = useId();
  const [customCodeFontDraft, setCustomCodeFontDraft] = useState(
    displayPrefs.codeFont.custom ?? '',
  );
  const [prevCodeFontCustom, setPrevCodeFontCustom] = useState(displayPrefs.codeFont.custom);
  if (displayPrefs.codeFont.custom !== prevCodeFontCustom) {
    setPrevCodeFontCustom(displayPrefs.codeFont.custom);
    setCustomCodeFontDraft(displayPrefs.codeFont.custom ?? '');
  }

  const [customTreeFontDraft, setCustomTreeFontDraft] = useState(
    displayPrefs.treeFont.custom ?? '',
  );
  const [prevTreeFontCustom, setPrevTreeFontCustom] = useState(displayPrefs.treeFont.custom);
  if (displayPrefs.treeFont.custom !== prevTreeFontCustom) {
    setPrevTreeFontCustom(displayPrefs.treeFont.custom);
    setCustomTreeFontDraft(displayPrefs.treeFont.custom ?? '');
  }

  const [customFontFeaturesDraft, setCustomFontFeaturesDraft] = useState(
    displayPrefs.codeFontFeatures.custom ?? '',
  );
  const [prevFontFeaturesCustom, setPrevFontFeaturesCustom] = useState(
    displayPrefs.codeFontFeatures.custom,
  );
  if (displayPrefs.codeFontFeatures.custom !== prevFontFeaturesCustom) {
    setPrevFontFeaturesCustom(displayPrefs.codeFontFeatures.custom);
    setCustomFontFeaturesDraft(displayPrefs.codeFontFeatures.custom ?? '');
  }

  const commitCustomCodeFont = () => {
    const custom = sanitizeFontFamilyName(customCodeFontDraft);
    setCustomCodeFontDraft(custom);
    onChange({ codeFont: { preset: 'custom', custom } });
  };

  const commitCustomTreeFont = () => {
    const custom = sanitizeFontFamilyName(customTreeFontDraft);
    setCustomTreeFontDraft(custom);
    onChange({ treeFont: { preset: 'custom', custom } });
  };

  const commitCustomFontFeatures = () => {
    const custom = sanitizeFontFeatures(customFontFeaturesDraft);
    setCustomFontFeaturesDraft(custom);
    onChange({ codeFontFeatures: { preset: 'custom', custom } });
  };

  return (
    <SettingsGroup>
      <SettingsSelect
        id={`${id}-code-font`}
        label='Code font'
        options={CODE_FONT_OPTIONS}
        value={displayPrefs.codeFont.preset}
        onValueChange={(preset: CodeFontPreset) => {
          if (preset === 'custom') {
            onChange({
              codeFont: {
                preset: 'custom',
                custom: sanitizeFontFamilyName(customCodeFontDraft),
              },
            });
            return;
          }
          onChange({ codeFont: { preset } });
        }}
      />
      {displayPrefs.codeFont.preset === 'custom' ? (
        <CustomFontInput
          id={`${id}-code-font-custom`}
          label='Custom code font'
          value={customCodeFontDraft}
          placeholder='Berkeley Mono'
          onChange={setCustomCodeFontDraft}
          onCommit={commitCustomCodeFont}
        />
      ) : null}

      <SettingsSelect
        id={`${id}-tree-font`}
        label='File tree font'
        options={TREE_FONT_OPTIONS}
        value={displayPrefs.treeFont.preset}
        onValueChange={(preset: TreeFontPreset) => {
          if (preset === 'custom') {
            onChange({
              treeFont: {
                preset: 'custom',
                custom: sanitizeFontFamilyName(customTreeFontDraft),
              },
            });
            return;
          }
          onChange({ treeFont: { preset } });
        }}
      />
      {displayPrefs.treeFont.preset === 'custom' ? (
        <CustomFontInput
          id={`${id}-tree-font-custom`}
          label='Custom file tree font'
          value={customTreeFontDraft}
          placeholder='SF Pro Text'
          onChange={setCustomTreeFontDraft}
          onCommit={commitCustomTreeFont}
        />
      ) : null}

      <SettingsRow label='Size'>
        <CodeMetricInput
          key={displayPrefs.codeFontSize}
          id={`${id}-font-size`}
          ariaLabel='Code font size'
          value={displayPrefs.codeFontSize}
          min={MIN_CODE_FONT_SIZE}
          max={MAX_CODE_FONT_SIZE}
          normalize={normalizeCodeFontSize}
          onChange={(codeFontSize) => onChange({ codeFontSize })}
        />
      </SettingsRow>

      <SettingsRow label='Line height'>
        <CodeMetricInput
          key={displayPrefs.codeLineHeight}
          id={`${id}-line-height`}
          ariaLabel='Code line height'
          value={displayPrefs.codeLineHeight}
          min={MIN_CODE_LINE_HEIGHT}
          max={MAX_CODE_LINE_HEIGHT}
          normalize={normalizeCodeLineHeight}
          onChange={(codeLineHeight) => onChange({ codeLineHeight })}
        />
      </SettingsRow>

      <SettingsSelect
        id={`${id}-font-features`}
        label='Features'
        options={CODE_FONT_FEATURE_OPTIONS}
        value={displayPrefs.codeFontFeatures.preset}
        onValueChange={(preset: CodeFontFeaturesPreset) => {
          if (preset === 'custom') {
            onChange({
              codeFontFeatures: {
                preset: 'custom',
                custom: sanitizeFontFeatures(customFontFeaturesDraft),
              },
            });
            return;
          }
          onChange({ codeFontFeatures: { preset } });
        }}
      />
      {displayPrefs.codeFontFeatures.preset === 'custom' ? (
        <CustomFontInput
          id={`${id}-font-features-custom`}
          label='Custom font features'
          value={customFontFeaturesDraft}
          placeholder='"liga" 1, "calt" 1'
          onChange={setCustomFontFeaturesDraft}
          onCommit={commitCustomFontFeatures}
        />
      ) : null}
    </SettingsGroup>
  );
}

type CustomFontInputProps = {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onCommit: () => void;
};

function CustomFontInput({
  id,
  label,
  value,
  placeholder,
  onChange,
  onCommit,
}: CustomFontInputProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      onCommit();
    }
  };

  return (
    <div className='flex flex-col gap-1.5 py-3'>
      <Label
        htmlFor={id}
        className='text-xs text-muted-foreground'
      >
        {label}
      </Label>
      <Input
        id={id}
        type='text'
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete='off'
        autoCorrect='off'
        autoCapitalize='off'
        className='h-8 text-sm'
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCommit}
        onKeyDown={handleKeyDown}
      />
    </div>
  );
}

type CodeMetricInputProps = {
  id: string;
  ariaLabel: string;
  value: number;
  min: number;
  max: number;
  normalize: (value: unknown) => number;
  onChange: (value: number) => void;
};

function CodeMetricInput({
  id,
  ariaLabel,
  value,
  min,
  max,
  normalize,
  onChange,
}: CodeMetricInputProps) {
  const [draft, setDraft] = useState(String(value));

  const commit = () => {
    const normalized = normalize(draft);
    setDraft(String(normalized));
    if (normalized !== value) {
      onChange(normalized);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
    }
  };

  return (
    <div className='flex items-center gap-1.5'>
      <Input
        id={id}
        type='number'
        inputMode='numeric'
        min={min}
        max={max}
        value={draft}
        aria-label={ariaLabel}
        className='h-8 w-16 text-sm'
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={handleKeyDown}
      />
      <span className='text-xs text-muted-foreground'>px</span>
    </div>
  );
}

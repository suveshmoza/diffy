import { useId, useState } from 'react';

import type { FileCollapsePrefs } from '@/domains/diff/prefs/file-collapse-prefs';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';

type FileCollapseSettingsProps = {
  prefs: FileCollapsePrefs;
  onSave: (prefs: FileCollapsePrefs) => Promise<void>;
};

export function FileCollapseSettings({ prefs, onSave }: FileCollapseSettingsProps) {
  const id = useId();
  const [draft, setDraft] = useState(prefs.patterns);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setIsSaving(true);
    setError('');
    try {
      await onSave({ patterns: draft });
    } catch {
      setError('Could not save collapse settings. Try again or shorten the pattern list.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section
      className='mt-6 border-t border-border/60 pt-4'
      aria-labelledby={`${id}-heading`}
    >
      <div className='grid gap-2'>
        <Label
          id={`${id}-heading`}
          htmlFor={id}
          className='text-sm font-semibold'
        >
          Collapse patterns
        </Label>
        <textarea
          id={id}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-describedby={`${id}-hint`}
          placeholder={'# One pattern per line\n*.min.js\ngenerated/\n!packages/app/bun.lock'}
          rows={7}
          spellCheck={false}
          disabled={isSaving}
          className='min-h-24 w-full resize-y rounded-lg border border-input bg-background/35 px-3 py-2 font-mono text-xs leading-5 text-foreground outline-none placeholder:text-[color:var(--gprv-settings-muted)] focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50'
        />
        <p
          id={`${id}-hint`}
          className='text-xs leading-relaxed text-[color:var(--gprv-settings-muted)]'
        >
          Rules apply when you open or refresh a pull request. Use .gitignore syntax and start a
          rule with ! to make an exception.
        </p>
        {error ? (
          <p
            role='alert'
            className='text-xs text-destructive'
          >
            {error}
          </p>
        ) : null}
        <Button
          type='button'
          variant='secondary'
          size='sm'
          className='justify-self-end'
          disabled={draft === prefs.patterns || isSaving}
          onClick={() => void save()}
        >
          {isSaving ? 'Saving…' : 'Save collapse patterns'}
        </Button>
      </div>
    </section>
  );
}

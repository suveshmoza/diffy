const skeletonWidths = ['28%', '51%', '38%', '65%', '44%', '55%', '32%'] as const;

type DiffLoadingPaneProps = {
  message: string;
  count?: string;
};

export function DiffLoadingPane({ message, count }: DiffLoadingPaneProps) {
  return (
    <div className='h-full min-w-0 overflow-hidden bg-background'>
      <div className='flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border bg-card px-4 py-2.5 sm:px-6'>
        <p
          role='status'
          className='text-sm font-medium'
        >
          {message}
        </p>
        {count ? <span className='text-xs text-muted-foreground tabular-nums'>{count}</span> : null}
      </div>
      <div
        aria-hidden='true'
        className='grid border-b border-border'
      >
        {skeletonWidths.map((width, index) => (
          <div
            key={width}
            className='flex h-7 min-w-0 items-center px-4 sm:px-6'
          >
            <span className='me-4 h-1.5 w-3 shrink-0 rounded-full bg-muted-foreground/15' />
            <span
              className={
                index === 3
                  ? 'h-2 rounded-full bg-primary/18'
                  : 'h-2 rounded-full bg-muted-foreground/15'
              }
              style={{ width }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

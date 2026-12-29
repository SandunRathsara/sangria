<script lang="ts">
  interface Props {
    value?: number | null;
    state: 'queued' | 'preparing' | 'downloading' | 'unknown' | 'paused' | 'completed' | 'failed';
    size?: 'sm' | 'md' | 'lg';
    label: string;
    valueText: string;
    justChanged?: boolean;
    instant?: boolean;
  }

  let {
    value = null,
    state,
    size = 'md',
    label,
    valueText,
    justChanged = false,
    instant = false,
  }: Props = $props();

  const safeValue = $derived(value !== null && Number.isFinite(value) ? value : null);
  const indeterminate = $derived(
    state === 'preparing' || state === 'unknown' || safeValue === null,
  );
  const clampedValue = $derived(safeValue === null ? 0 : Math.min(100, Math.max(0, safeValue)));
  const ariaValueNow = $derived(
    indeterminate ? undefined : state === 'completed' ? 100 : Math.floor(clampedValue),
  );
  const cssProgress = $derived(
    indeterminate ? undefined : state === 'completed' ? 100 : clampedValue,
  );
</script>

<div
  class="progress"
  data-state={state}
  data-size={size === 'lg' ? 'lg' : size === 'sm' ? 'sm' : undefined}
  data-just-changed={justChanged ? 'true' : undefined}
  data-instant={instant ? 'true' : undefined}
  role="progressbar"
  aria-label={label}
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={ariaValueNow}
  aria-valuetext={valueText}
  style:--progress={cssProgress}
>
  <div class="progress__track">
    <div class="progress__fill">
      {#if size === 'lg'}<div class="progress__fizz"></div>{/if}
      <div class="progress__sheen"></div>
    </div>
  </div>
  <div class="progress__tip"></div>
</div>

<style>
  .progress {
    position: relative;
    height: var(--size-progress-md);
    --progress: 0;
  }
  .progress[data-size='lg'] {
    height: var(--size-progress-lg);
  }
  .progress[data-size='sm'] {
    height: 0.25rem;
  }
  .progress__track {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: var(--radius-full);
    background: var(--progress-track);
    isolation: isolate;
  }
  .progress__fill,
  .progress__tip {
    position: absolute;
    inset: 0;
    transform: translateX(calc(var(--progress) * 1% - 100%));
    transition: transform var(--duration-progress) linear;
  }
  .progress__fill {
    overflow: hidden;
    border-radius: inherit;
    background: var(--progress-fill);
  }
  .progress__fill::before {
    content: '';
    position: absolute;
    inset: 0;
    background: var(--progress-completed);
    opacity: 0;
    transition: opacity var(--duration-slow) var(--ease-out);
  }
  .progress__fill::after {
    content: '';
    position: absolute;
    inset: 0;
    background: var(--progress-gloss);
  }
  .progress__sheen {
    position: absolute;
    inset: 0 auto 0 0;
    width: 30%;
    background: var(--progress-sheen);
    transform: translateX(-100%);
    opacity: 0;
  }
  .progress__tip {
    display: none;
    pointer-events: none;
  }
  .progress__tip::after {
    content: '';
    position: absolute;
    right: -0.875rem;
    top: 50%;
    width: 2.25rem;
    height: 2.25rem;
    margin-top: -1.125rem;
    background: var(--progress-tip);
  }
  .progress[data-size='lg'] .progress__tip::after {
    right: -1rem;
    width: 3rem;
    height: 3rem;
    margin-top: -1.5rem;
  }

  /* After a full resync or when the tab becomes visible again: jump, do not sweep */
  .progress[data-instant='true'] .progress__fill,
  .progress[data-instant='true'] .progress__tip {
    transition: none;
  }

  /* downloading */
  .progress[data-state='downloading'] .progress__sheen {
    opacity: 1;
    animation: progress-sheen var(--duration-sheen) var(--ease-in-out) infinite;
  }
  .progress[data-state='downloading'] .progress__tip {
    display: block;
  }
  .progress[data-state='downloading'] .progress__tip::after {
    animation: progress-pulse var(--duration-pulse) ease-in-out infinite alternate;
  }
  @keyframes progress-sheen {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(334%);
    }
  }
  @keyframes progress-pulse {
    from {
      opacity: 0.45;
    }
    to {
      opacity: 1;
    }
  }

  /* fizz: bubbles inside the large bar only */
  .progress__fizz {
    display: none;
  }
  .progress[data-size='lg'][data-state='downloading'] .progress__fizz {
    display: block;
    position: absolute;
    inset: 0 -4rem 0 0;
    background-image:
      radial-gradient(
        circle at 0.75rem 0.875rem,
        var(--progress-fizz) 0 0.125rem,
        transparent 0.1625rem
      ),
      radial-gradient(
        circle at 2.125rem 0.375rem,
        var(--progress-fizz) 0 0.0875rem,
        transparent 0.125rem
      ),
      radial-gradient(
        circle at 3.25rem 0.75rem,
        var(--progress-fizz) 0 0.0625rem,
        transparent 0.1rem
      );
    background-size: 4rem 100%;
    animation: progress-fizz 3200ms linear infinite;
  }
  @keyframes progress-fizz {
    from {
      transform: translateX(-4rem);
    }
    to {
      transform: none;
    }
  }

  /* preparing, and downloading with unknown size: no aria-valuenow, no --progress */
  .progress[data-state='preparing'] .progress__fill,
  .progress[data-state='unknown'] .progress__fill {
    width: 40%;
    right: auto;
    transition: none;
    animation: progress-slide var(--duration-slide) var(--ease-in-out) infinite;
  }
  .progress[data-state='preparing'] .progress__fill {
    background: var(--progress-preparing);
  }
  @keyframes progress-slide {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(250%);
    }
  }

  /* calm states */
  .progress[data-state='paused'] .progress__fill,
  .progress[data-state='queued'] .progress__fill {
    background: var(--progress-paused);
  }
  .progress[data-state='failed'] .progress__fill {
    background: var(--progress-failed);
  }
  .progress[data-state='paused'] .progress__fill::after,
  .progress[data-state='queued'] .progress__fill::after,
  .progress[data-state='failed'] .progress__fill::after {
    opacity: 0;
  }

  /* completed: fill runs to the end, then turns green, with one last sheen */
  .progress[data-state='completed'] {
    --progress: 100;
  }
  .progress[data-state='completed'] .progress__fill {
    transition: transform var(--duration-slow) var(--ease-out);
  }
  .progress[data-state='completed'] .progress__fill::before {
    opacity: 1;
    transition-delay: var(--duration-base);
  }
  .progress[data-state='completed'][data-just-changed='true'] .progress__sheen {
    opacity: 1;
    animation: progress-sheen 700ms var(--ease-out) 1 both;
    animation-delay: var(--duration-base);
  }

  /* Small bar in the torrent file list: no sheen, no tip */
  .progress[data-size='sm'] .progress__sheen,
  .progress[data-size='sm'] .progress__tip {
    display: none;
  }

  /* No live data: freeze in place */
  :global([data-stale='true']) .progress *,
  :global([data-stale='true']) .progress *::after {
    animation-play-state: paused;
  }
  :global([data-stale='true']) .progress__tip,
  :global([data-stale='true']) .progress__sheen {
    opacity: 0 !important;
  }

  @media (prefers-reduced-motion: reduce) {
    .progress *,
    .progress *::after {
      animation: none !important;
    }
    .progress__sheen,
    .progress__tip {
      opacity: 0 !important;
    }
    .progress[data-state='preparing'] .progress__fill,
    .progress[data-state='unknown'] .progress__fill {
      width: 100%;
      transform: none;
      opacity: 0.55;
    }
  }
</style>

<script lang="ts">
  interface Props {
    value?: number | null;
    state: 'preparing' | 'downloading' | 'unknown' | 'paused' | 'completed' | 'failed';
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
    <div class="progress__fill"></div>
  </div>
</div>

<style>
  .progress {
    position: relative;
    height: var(--size-progress-md);
    --progress: 0;
  }
  .progress[data-size='lg'],
  .progress[data-size='sm'] {
    height: var(--size-progress-lg);
  }
  .progress__track {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background: var(--progress-track);
  }
  .progress[data-size] .progress__track {
    border-radius: 2px;
  }
  .progress__fill {
    position: absolute;
    inset: 0;
    background: var(--progress-fill);
    transform: translateX(calc(var(--progress) * 1% - 100%));
    transition: transform var(--duration-progress) linear;
  }

  /* After a full resync or when the tab becomes visible again: jump, do not sweep */
  .progress[data-instant='true'] .progress__fill {
    transition: none;
  }

  /* preparing, and downloading with unknown size: no aria-valuenow, no --progress */
  .progress[data-state='preparing'] .progress__fill,
  .progress[data-state='unknown'] .progress__fill {
    width: 30%;
    right: auto;
    transition: none;
    animation: progress-slide var(--duration-slide) var(--ease-in-out) infinite;
  }
  @keyframes progress-slide {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(334%);
    }
  }

  .progress[data-state='preparing'] .progress__fill,
  .progress[data-state='paused'] .progress__fill,
  .progress[data-state='failed'] .progress__fill {
    background: var(--progress-muted);
  }

  /* completed: the fill runs to the end, then turns green */
  .progress[data-state='completed'] {
    --progress: 100;
  }
  .progress[data-state='completed'] .progress__fill {
    background: var(--progress-completed);
    transition:
      transform var(--duration-slow) var(--ease-out),
      background-color var(--duration-base) var(--ease-out) var(--duration-slow);
  }

  /* No live data: freeze in place */
  :global([data-stale='true']) .progress__fill {
    animation-play-state: paused;
  }

  @media (prefers-reduced-motion: reduce) {
    .progress__fill {
      animation: none !important;
    }
    .progress[data-state='preparing'] .progress__fill,
    .progress[data-state='unknown'] .progress__fill {
      width: 100%;
      transform: none;
      opacity: 0.55;
    }
  }
</style>

<script lang="ts">
  import { t } from '../lib/strings';
  import IconButton from './IconButton.svelte';
  import Menu, { type MenuItem } from './Menu.svelte';

  interface Props {
    disabled?: boolean;
    canPauseAll: boolean;
    canResumeAll: boolean;
    canClearFinished: boolean;
    onPauseAll: () => void;
    onResumeAll: () => void;
    onClearFinished: () => void;
  }

  let {
    disabled = false,
    canPauseAll,
    canResumeAll,
    canClearFinished,
    onPauseAll,
    onResumeAll,
    onClearFinished,
  }: Props = $props();

  let open = $state(false);

  const items = $derived<MenuItem[]>([
    {
      kind: 'item',
      id: 'pause-all',
      label: t('bulk.pauseAll'),
      icon: 'pause',
      disabled: !canPauseAll,
      onselect: onPauseAll,
    },
    {
      kind: 'item',
      id: 'resume-all',
      label: t('bulk.resumeAll'),
      icon: 'play',
      disabled: !canResumeAll,
      onselect: onResumeAll,
    },
    { kind: 'separator' },
    {
      kind: 'item',
      id: 'clear-finished',
      label: t('bulk.clearFinished'),
      icon: 'clear',
      disabled: !canClearFinished,
      onselect: onClearFinished,
    },
  ]);

  $effect(() => {
    if (disabled) open = false;
  });

  function toggle(): void {
    if (disabled) return;
    open = !open;
  }
</script>

<div class="bulk-actions">
  <IconButton
    icon="more"
    label={t('bulk.open')}
    haspopup="menu"
    expanded={open}
    {disabled}
    onclick={toggle}
  />
  <Menu
    {open}
    {items}
    label={t('bulk.open')}
    onclose={() => {
      open = false;
    }}
  />
</div>

<style>
  .bulk-actions {
    position: relative;
    display: inline-flex;
    justify-self: end;
  }
</style>

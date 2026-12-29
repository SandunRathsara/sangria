<script lang="ts" module>
  let confirmBodyId = 0;
</script>

<script lang="ts">
  import { t } from '../lib/strings';
  import Button from './Button.svelte';
  import Checkbox from './Checkbox.svelte';
  import Dialog from './Dialog.svelte';

  interface ConfirmCheckbox {
    label: string;
    checked: boolean;
    hintChecked?: string;
    hintUnchecked?: string;
    onChange: (checked: boolean) => void;
  }

  interface Props {
    open: boolean;
    title: string;
    body: string;
    confirmLabel: string;
    confirmVariant?: 'danger' | 'primary';
    checkbox?: ConfirmCheckbox;
    onconfirm: () => void;
    oncancel: () => void;
  }

  let {
    open,
    title,
    body,
    confirmLabel,
    confirmVariant = 'danger',
    checkbox,
    onconfirm,
    oncancel,
  }: Props = $props();

  const bodyId = `confirm-body-${++confirmBodyId}`;
  let checked = $state(false);

  $effect(() => {
    if (open) checked = checkbox?.checked ?? false;
  });

  const hint = $derived(checked ? checkbox?.hintChecked : checkbox?.hintUnchecked);

  function handleCheckbox(next: boolean) {
    checked = next;
    checkbox?.onChange(next);
  }
</script>

<Dialog
  {open}
  {title}
  size="sm"
  role="alertdialog"
  describedBy={bodyId}
  hideClose={true}
  onclose={oncancel}
>
  <p id={bodyId}>{body}</p>
  {#if checkbox}
    <Checkbox {checked} label={checkbox.label} {hint} onchange={handleCheckbox} />
  {/if}
  {#snippet footer()}
    <Button variant="secondary" data-autofocus="true" onclick={oncancel}>
      {t('common.cancel')}
    </Button>
    <Button variant={confirmVariant} onclick={onconfirm}>{confirmLabel}</Button>
  {/snippet}
</Dialog>

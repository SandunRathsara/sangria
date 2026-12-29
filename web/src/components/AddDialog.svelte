<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { ApiError, createProbes, deleteProbe } from '../lib/api/client';
  import type { RejectedLink } from '../lib/api/types';
  import { readClipboardLinks, readClipboardRaw, type ClipboardReadResult } from '../lib/clipboard';
  import { parseLinkBatch } from '../lib/links';
  import { t } from '../lib/strings';
  import { probesStore } from '../lib/stores/probes.svelte';
  import { toastsStore } from '../lib/stores/toasts.svelte';
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  import IconButton from './IconButton.svelte';
  import InvalidLineList from './InvalidLineList.svelte';
  import LinkInput from './LinkInput.svelte';

  interface Props {
    open: boolean;
    initialText?: string;
    initialBadge?: 'clipboard' | 'share' | null;
    skipClipboard?: boolean;
    onClose: () => void;
  }

  let {
    open,
    initialText = '',
    initialBadge = null,
    skipClipboard = false,
    onClose,
  }: Props = $props();

  let step = $state<'links' | 'preview'>('links');
  let text = $state('');
  let badge = $state<'clipboard' | 'share' | null>(null);
  let clipboardUnavailable = $state(false);
  let serverRejected = $state<RejectedLink[]>([]);
  let serverTooMany = $state(false);
  let batchRejected = $state<RejectedLink[]>([]);
  let probeIds = $state<number[]>([]);
  let submitting = $state(false);
  let cancelling = $state(false);

  let wasOpen = false;
  let sessionToken = 0;
  let edited = false;

  const parsed = $derived(parseLinkBatch(text));
  const submitDisabled = $derived(
    parsed.valid.length === 0 || parsed.tooMany || serverTooMany || submitting,
  );
  const activeProbes = $derived(
    probeIds.flatMap((id) => {
      const probe = probesStore.items.find((item) => item.id === id);
      return probe ? [probe] : [];
    }),
  );

  async function loadClipboard(token: number): Promise<void> {
    let result: ClipboardReadResult;
    try {
      result = await readClipboardLinks();
    } catch {
      result = { status: 'unavailable' };
    }
    if (token !== sessionToken || !open) return;
    if (result.status === 'links') {
      if (!edited) {
        text = result.text;
        badge = 'clipboard';
      }
    } else if (result.status === 'unavailable') {
      clipboardUnavailable = true;
    }
  }

  function startSession(): void {
    step = 'links';
    text = '';
    badge = null;
    clipboardUnavailable = false;
    serverRejected = [];
    serverTooMany = false;
    batchRejected = [];
    probeIds = [];
    submitting = false;
    cancelling = false;
    edited = false;
    const token = ++sessionToken;
    const initial = initialText ?? '';
    if (initial !== '') {
      text = initial;
      badge = initialBadge ?? null;
      return;
    }
    if (skipClipboard) return;
    void loadClipboard(token);
  }

  async function cancelRemaining(): Promise<void> {
    const ids = [...probeIds];
    probeIds = [];
    for (const id of ids) probesStore.remove(id);
    await Promise.all(
      ids.map(async (id) => {
        try {
          await deleteProbe(id);
        } catch {
          // Deleting an already-discarded probe is idempotent on the server.
        }
      }),
    );
  }

  async function discardProbes(ids: number[]): Promise<void> {
    for (const id of ids) probesStore.remove(id);
    await Promise.all(
      ids.map(async (id) => {
        try {
          await deleteProbe(id);
        } catch {
          // Ignore cleanup errors.
        }
      }),
    );
  }

  async function handleClose(): Promise<void> {
    if (cancelling) return;
    sessionToken += 1;
    if (probeIds.length === 0) {
      onClose();
      return;
    }
    cancelling = true;
    try {
      await cancelRemaining();
    } finally {
      cancelling = false;
    }
    onClose();
  }

  async function handleBack(): Promise<void> {
    if (cancelling) return;
    cancelling = true;
    try {
      await cancelRemaining();
    } finally {
      cancelling = false;
    }
    step = 'links';
    batchRejected = [];
    serverRejected = [];
    serverTooMany = false;
  }

  async function handleCancelProbe(id: number): Promise<void> {
    probeIds = probeIds.filter((value) => value !== id);
    probesStore.remove(id);
    try {
      await deleteProbe(id);
    } catch {
      // The probe is gone locally either way.
    }
    if (step === 'preview' && probeIds.length === 0) {
      await handleClose();
    }
  }

  function handleValueChange(next: string): void {
    edited = true;
    text = next;
    badge = null;
    serverRejected = [];
    serverTooMany = false;
  }

  async function handlePasteClick(): Promise<void> {
    const raw = await readClipboardRaw();
    if (raw !== null) handleValueChange(raw);
  }

  async function handleSubmit(): Promise<void> {
    if (submitting || cancelling) return;
    if (submitDisabled) return;
    submitting = true;
    serverRejected = [];
    serverTooMany = false;
    const token = sessionToken;
    try {
      const response = await createProbes({ text });
      if (token !== sessionToken || !open) {
        await discardProbes(response.probes.map((probe) => probe.id));
        return;
      }
      if (response.probes.length === 0) {
        serverRejected = response.rejected;
        return;
      }
      for (const probe of response.probes) probesStore.upsert(probe);
      probeIds = response.probes.map((probe) => probe.id);
      batchRejected = response.rejected;
      step = 'preview';
    } catch (error) {
      if (error instanceof ApiError && error.code === 'too_many_links') {
        serverTooMany = true;
      } else {
        toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
      }
    } finally {
      submitting = false;
    }
  }

  $effect(() => {
    const isOpen = open;
    if (isOpen && !wasOpen) {
      wasOpen = true;
      untrack(startSession);
    } else if (!isOpen && wasOpen) {
      wasOpen = false;
      untrack(() => {
        sessionToken += 1;
        void cancelRemaining();
      });
    }
  });

  onDestroy(() => {
    sessionToken += 1;
    void cancelRemaining();
  });
</script>

{#snippet linksFooter()}
  <Button variant="secondary" onclick={() => void handleClose()}>{t('common.cancel')}</Button>
  <Button
    variant="primary"
    busy={submitting}
    disabled={submitDisabled || cancelling}
    onclick={() => void handleSubmit()}
  >
    {t('add.submit')}
  </Button>
{/snippet}

<Dialog
  {open}
  size="md"
  title={step === 'links' ? t('add.title') : t('add.previewTitle')}
  onback={step === 'preview' ? () => void handleBack() : undefined}
  onclose={() => void handleClose()}
  backdropClosable={step === 'links' && text.trim() === ''}
  footer={step === 'links' ? linksFooter : undefined}
>
  {#if step === 'links'}
    <LinkInput
      value={text}
      sourceBadge={badge}
      {clipboardUnavailable}
      serverRejected={serverRejected.length > 0 ? serverRejected : undefined}
      {serverTooMany}
      disabled={submitting}
      onValueChange={handleValueChange}
      onClearBadge={() => (badge = null)}
      onPasteClick={handlePasteClick}
      onSubmit={() => void handleSubmit()}
    />
  {:else}
    <div class="add-preview">
      {#if activeProbes.length > 0}
        <ul class="add-preview__list">
          {#each activeProbes as probe (probe.id)}
            <li class="add-preview__probe" data-probe-id={probe.id} data-status={probe.status}>
              <div class="add-preview__head">
                <div class="add-preview__text">
                  <p class="add-preview__name">{probe.name}</p>
                  <p class="add-preview__status">{probe.kind} · {probe.status}</p>
                </div>
                <IconButton
                  icon="close"
                  label={t('preview.cancelNamed', { name: probe.name })}
                  onclick={() => void handleCancelProbe(probe.id)}
                />
              </div>
            </li>
          {/each}
        </ul>
      {/if}
      {#if batchRejected.length > 0}
        <section class="add-preview__skipped" aria-label={t('add.skipped')}>
          <h3 class="add-preview__skipped-title">{t('add.skipped')}</h3>
          <InvalidLineList items={batchRejected} />
        </section>
      {/if}
    </div>
  {/if}
</Dialog>

<style>
  .add-preview {
    display: grid;
    gap: var(--space-4);
  }
  .add-preview__list {
    display: grid;
    gap: var(--space-3);
  }
  .add-preview__probe {
    padding: var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface-2);
  }
  .add-preview__head {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
  }
  .add-preview__text {
    flex: 1;
    min-width: 0;
  }
  .add-preview__name {
    font-weight: var(--weight-semibold);
    line-height: var(--leading-sm);
    overflow-wrap: anywhere;
  }
  .add-preview__status {
    margin-top: var(--space-1);
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    color: var(--color-text-2);
  }
  .add-preview__skipped {
    display: grid;
    gap: var(--space-1);
  }
  .add-preview__skipped-title {
    font-size: var(--text-sm);
    line-height: var(--leading-sm);
    font-weight: var(--weight-semibold);
  }
</style>

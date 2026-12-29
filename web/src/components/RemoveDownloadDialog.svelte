<script lang="ts">
  import type { Download } from '../lib/api/types';
  import { deleteDownload } from '../lib/api/client';
  import { formatBytes } from '../lib/format';
  import { t } from '../lib/strings';
  import { downloadsStore } from '../lib/stores/downloads.svelte';
  import { toastsStore } from '../lib/stores/toasts.svelte';
  import ConfirmDialog from './ConfirmDialog.svelte';

  interface Props {
    download: Download | null;
    open: boolean;
    hostName?: string;
    onClose: () => void;
    onRemoved?: (id: number, deletedFiles: boolean) => void;
  }

  let { download, open, onClose, onRemoved }: Props = $props();

  let checked = $state(true);
  let pending = $state(false);
  let openKey = '';

  const dialogOpen = $derived(open && download !== null);
  const isCompleted = $derived(download?.status === 'completed');
  const isFailedEmpty = $derived(download?.status === 'failed' && download.completed_bytes === 0);
  const displayPath = $derived(download ? (download.path ?? download.dir) : '');
  const sizeToDelete = $derived.by(() => {
    if (!download) return 0;
    return download.completed_bytes > 0 ? download.completed_bytes : (download.total_bytes ?? 0);
  });

  $effect(() => {
    const key = open && download ? `${download.id}:${download.status}` : '';
    if (key !== openKey) {
      openKey = key;
      if (open && download) {
        checked = download.status !== 'completed';
      }
    }
  });

  const body = $derived(
    download
      ? t(isCompleted ? 'remove.bodyCompleted' : 'remove.bodyUnfinished', {
          name: download.name,
        })
      : '',
  );

  const hintChecked = $derived(
    t('remove.deleteHint', { size: formatBytes(sizeToDelete), path: displayPath }),
  );
  const hintUnchecked = $derived(t('remove.keepHint', { path: displayPath }));

  const checkbox = $derived.by(() => {
    if (!download || isFailedEmpty) return undefined;
    return {
      label: t(isCompleted ? 'remove.deleteFiles' : 'remove.deletePartial'),
      checked,
      hintChecked,
      hintUnchecked,
      onChange: (next: boolean) => {
        checked = next;
      },
    };
  });

  const confirmLabel = $derived(
    !isFailedEmpty && checked ? t('remove.confirmDelete') : t('action.remove'),
  );

  function handleCancel() {
    if (pending) return;
    onClose();
  }

  async function handleConfirm() {
    if (!download || pending) return;
    pending = true;
    const target = download;
    const deleteFiles = isFailedEmpty ? true : checked;
    try {
      await deleteDownload(target.id, deleteFiles);
      downloadsStore.remove(target.id);
      toastsStore.push({
        tone: 'info',
        title: t(deleteFiles ? 'toast.removedFiles' : 'toast.removed'),
      });
      onRemoved?.(target.id, deleteFiles);
      onClose();
    } catch {
      toastsStore.push({ tone: 'danger', title: t('toast.actionFailed') });
    } finally {
      pending = false;
    }
  }
</script>

<ConfirmDialog
  open={dialogOpen}
  title={t('remove.title')}
  {body}
  {confirmLabel}
  confirmVariant="danger"
  {checkbox}
  onconfirm={() => {
    void handleConfirm();
  }}
  oncancel={handleCancel}
/>

<script lang="ts">
  import Button from '../components/Button.svelte';
  import Checkbox from '../components/Checkbox.svelte';
  import ConfirmDialog from '../components/ConfirmDialog.svelte';
  import Dialog from '../components/Dialog.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import Field from '../components/Field.svelte';
  import Icon from '../components/Icon.svelte';
  import IconButton from '../components/IconButton.svelte';
  import Input from '../components/Input.svelte';
  import Menu, { type MenuItem } from '../components/Menu.svelte';
  import Notice from '../components/Notice.svelte';
  import Segmented from '../components/Segmented.svelte';
  import Switch from '../components/Switch.svelte';
  import ToastRegion, { type ToastItem } from '../components/ToastRegion.svelte';
  import { t } from '../lib/strings';

  type ThemeChoice = 'system' | 'dark' | 'light';

  interface ThemeApi {
    read: () => ThemeChoice;
    set: (theme: ThemeChoice) => ThemeChoice;
  }

  function themeApi(): ThemeApi | undefined {
    return (window as unknown as { sangriaTheme?: ThemeApi }).sangriaTheme;
  }

  function storedTheme(): ThemeChoice {
    try {
      const value = window.localStorage.getItem('sangria.theme');
      if (value === 'dark' || value === 'light') return value;
    } catch {
      /* ignore storage errors in the gallery */
    }
    return 'system';
  }

  let theme = $state<ThemeChoice>(typeof window === 'undefined' ? 'system' : storedTheme());
  const buttonVariants = ['primary', 'secondary', 'ghost', 'danger', 'danger-quiet'] as const;

  function chooseTheme(next: string) {
    const value: ThemeChoice = next === 'dark' || next === 'light' ? next : 'system';
    theme = value;
    const api = themeApi();
    if (api) {
      api.set(value);
      return;
    }
    try {
      if (value === 'system') window.localStorage.removeItem('sangria.theme');
      else window.localStorage.setItem('sangria.theme', value);
    } catch {
      /* ignore */
    }
    const root = document.documentElement;
    if (value === 'system') root.removeAttribute('data-theme');
    else root.dataset.theme = value;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', value === 'light' ? '#fbf5f3' : '#140b0f');
  }

  let inputValue = $state('toolkit-2.4.zip');
  let inputInvalid = $state(true);
  let checkboxOn = $state(false);
  let switchOn = $state(true);
  let demoSwitchOff = $state(false);
  let actionMessage = $state('');

  let activeDialog = $state<'none' | 'md' | 'lg' | 'confirm'>('none');
  let confirmDeleteFiles = $state(true);
  let menuOpen = $state(false);

  const menuItems: MenuItem[] = [
    {
      kind: 'item',
      id: 'default',
      label: 'Make default',
      icon: 'star',
      onselect: () => (actionMessage = 'Make default'),
    },
    {
      kind: 'item',
      id: 'edit',
      label: 'Edit location',
      icon: 'edit',
      onselect: () => (actionMessage = 'Edit location'),
    },
    { kind: 'separator' },
    {
      kind: 'item',
      id: 'delete',
      label: 'Delete',
      icon: 'trash',
      danger: true,
      onselect: () => (actionMessage = 'Delete'),
    },
  ];

  function initialToasts(): ToastItem[] {
    return [
      {
        id: 'info',
        tone: 'info',
        title: t('toast.linkCopied'),
        ondismiss: () => dismissToast('info'),
      },
      {
        id: 'success',
        tone: 'success',
        title: t('toast.completed'),
        detail: t('toast.nameAndDetail', {
          name: 'blender-5.1.0-linux-x64.tar.xz',
          detail: '412.6 MiB',
        }),
        actionLabel: t('toast.view'),
        onaction: () => {
          actionMessage = 'Toast action: View';
        },
        ondismiss: () => dismissToast('success'),
      },
      {
        id: 'danger',
        tone: 'danger',
        title: t('toast.failed'),
        detail: t('toast.nameAndDetail', {
          name: 'imagenet-sample-annotations-v2.zip',
          detail: t('dlError.access_denied'),
        }),
        actionLabel: t('toast.view'),
        onaction: () => {
          actionMessage = 'Toast action: View failed';
        },
        ondismiss: () => dismissToast('danger'),
      },
    ];
  }

  let toasts = $state<ToastItem[]>(initialToasts());

  function dismissToast(id: string) {
    toasts = toasts.filter((toast) => toast.id !== id);
  }

  function resetToasts() {
    toasts = initialToasts();
  }

  const removeConfirmLabel = $derived(
    confirmDeleteFiles ? t('remove.confirmDelete') : t('action.remove'),
  );
</script>

<div class="dev-page">
  <header class="dev-header">
    <h1 class="dev-title">Component states</h1>
    <div class="dev-theme">
      <Segmented
        label={t('settings.theme')}
        options={[
          { value: 'system', label: t('settings.themeSystem') },
          { value: 'dark', label: t('settings.themeDark') },
          { value: 'light', label: t('settings.themeLight') },
        ]}
        value={theme}
        onchange={chooseTheme}
      />
    </div>
  </header>

  <main class="dev-gallery">
    <section>
      <h2 class="dev-section-title">Icon</h2>
      <div class="dev-row">
        <div class="dev-item">
          <Icon name="settings" size="sm" />
          <span class="dev-caption">sm</span>
        </div>
        <div class="dev-item">
          <Icon name="settings" />
          <span class="dev-caption">md</span>
        </div>
        <div class="dev-item">
          <Icon name="loc-download" size="lg" />
          <span class="dev-caption">lg</span>
        </div>
        <div class="dev-item">
          <Icon name="spinner" spin />
          <span class="dev-caption">spin</span>
        </div>
      </div>
    </section>

    <section>
      <h2 class="dev-section-title">Button</h2>
      {#each buttonVariants as variant (variant)}
        <div class="dev-row">
          <div class="dev-item">
            <Button {variant}>Start download</Button>
            <span class="dev-caption">default</span>
          </div>
          <div class="dev-item">
            <Button {variant} disabled>Start download</Button>
            <span class="dev-caption">disabled</span>
          </div>
          <div class="dev-item">
            <Button {variant} busy>Start download</Button>
            <span class="dev-caption">loading</span>
          </div>
          <div class="dev-item">
            <Button {variant} icon="plus">With icon</Button>
            <span class="dev-caption">icon</span>
          </div>
        </div>
      {/each}
      <div class="dev-row">
        <div class="dev-item dev-item--wide">
          <Button variant="primary" block>Block button</Button>
          <span class="dev-caption">block</span>
        </div>
      </div>
    </section>

    <section>
      <h2 class="dev-section-title">IconButton</h2>
      <div class="dev-row">
        <div class="dev-item">
          <IconButton icon="pause" label="Pause" />
          <span class="dev-caption">default</span>
        </div>
        <div class="dev-item">
          <IconButton icon="pause" label="Pause" disabled />
          <span class="dev-caption">disabled</span>
        </div>
        <div class="dev-item">
          <IconButton icon="more" label={t('common.more')} expanded={true} haspopup="menu" />
          <span class="dev-caption">expanded</span>
        </div>
      </div>
    </section>

    <section>
      <h2 class="dev-section-title">Input and Field</h2>
      <div class="dev-row">
        <div class="dev-item">
          <Input
            id="dev-input-default"
            value={inputValue}
            oninput={(event) => (inputValue = event.currentTarget.value)}
          />
          <span class="dev-caption">default</span>
        </div>
        <div class="dev-item">
          <Input id="dev-input-invalid" value={inputValue} invalid />
          <span class="dev-caption">invalid</span>
        </div>
        <div class="dev-item">
          <Input id="dev-input-disabled" value={inputValue} disabled />
          <span class="dev-caption">disabled</span>
        </div>
        <div class="dev-item">
          <Input id="dev-input-mono" value="/home/sam/Downloads" mono />
          <span class="dev-caption">mono</span>
        </div>
      </div>
      <div class="dev-columns">
        <Field label="Name" forId="dev-field-name" hint="A short name for this location.">
          {#snippet children(field)}
            <Input
              id="dev-field-name"
              value={inputValue}
              describedBy={field.describedBy}
              invalid={field.invalid}
              oninput={(event) => (inputValue = event.currentTarget.value)}
            />
          {/snippet}
        </Field>
        <Field label="Name" forId="dev-field-error" error={t('loc.errNameTaken')}>
          {#snippet children(field)}
            <Input
              id="dev-field-error"
              value="Movies"
              describedBy={field.describedBy}
              invalid={field.invalid}
            />
          {/snippet}
        </Field>
      </div>
      <div class="dev-row">
        <div class="dev-item">
          <Input id="dev-input-toggle-invalid" value={inputValue} invalid={inputInvalid} />
          <Button variant="secondary" onclick={() => (inputInvalid = !inputInvalid)}>
            Toggle invalid
          </Button>
          <span class="dev-caption">aria-invalid toggle</span>
        </div>
      </div>
    </section>

    <section>
      <h2 class="dev-section-title">Checkbox and Switch</h2>
      <div class="dev-row">
        <Checkbox
          checked={checkboxOn}
          label="Also delete partial files"
          hint="Deletes 264.9 MiB from /home/sam/Downloads. This cannot be undone."
          onchange={(value) => (checkboxOn = value)}
        />
      </div>
      <div class="dev-row">
        <div class="dev-item dev-item--wide">
          <Switch
            checked={switchOn}
            label={t('settings.notifyToggle')}
            hint={t('settings.notifyHint')}
            onchange={(value) => (switchOn = value)}
          />
          <span class="dev-caption">on / interactive</span>
        </div>
        <div class="dev-item dev-item--wide">
          <Switch
            checked={demoSwitchOff}
            label="Notify this device"
            hint={t('settings.notifyBlocked')}
            disabled
            onchange={(value) => (demoSwitchOff = value)}
          />
          <span class="dev-caption">disabled</span>
        </div>
      </div>
    </section>

    <section>
      <h2 class="dev-section-title">Segmented</h2>
      <div class="dev-row">
        <div class="dev-item dev-item--wide">
          <Segmented
            label={t('settings.theme')}
            options={[
              { value: 'system', label: t('settings.themeSystem') },
              { value: 'dark', label: t('settings.themeDark') },
              { value: 'light', label: t('settings.themeLight') },
            ]}
            value={theme}
            onchange={chooseTheme}
          />
          <span class="dev-caption">theme switcher</span>
        </div>
        <div class="dev-item dev-item--wide">
          <Segmented
            label="Disabled choices"
            options={[
              { value: 'one', label: 'One' },
              { value: 'two', label: 'Two' },
            ]}
            value="one"
            disabled
            onchange={() => undefined}
          />
          <span class="dev-caption">disabled</span>
        </div>
      </div>
    </section>

    <section>
      <h2 class="dev-section-title">Notice</h2>
      <div class="dev-stack">
        <Notice title={t('loc.onlyTitle')} detail={t('loc.onlyBody')} />
        <Notice tone="warning" title={t('settings.notifyBlocked')} />
        <Notice tone="danger" title={t('toast.actionFailed')} detail={t('dlError.access_denied')} />
      </div>
    </section>

    <section>
      <h2 class="dev-section-title">EmptyState</h2>
      <div class="dev-stack">
        <EmptyState
          icon="loc-download"
          title={t('empty.title')}
          body={t('empty.body', { host: 'homeserver' })}
          actionLabel={t('header.add')}
          actionVariant="primary"
          actionIcon="plus"
          actionClass="empty-state__add"
          onaction={() => (actionMessage = 'EmptyState: Add download')}
        />
        <EmptyState
          icon="no-results"
          title={t('empty.searchTitle', { query: 'fedora' })}
          body={t('empty.searchBody')}
          actionLabel={t('empty.searchAction')}
          onaction={() => (actionMessage = 'EmptyState: Clear search')}
        />
      </div>
    </section>

    <section>
      <h2 class="dev-section-title">Skeleton</h2>
      <div class="dev-row">
        <div class="dev-item dev-item--wide">
          <span class="skeleton skeleton--wide"></span>
          <span class="skeleton skeleton--half"></span>
          <span class="skeleton skeleton--tile"></span>
          <span class="dev-caption">skeleton</span>
        </div>
      </div>
    </section>

    <section>
      <h2 class="dev-section-title">Menu</h2>
      <div class="dev-row">
        <div class="dev-menu-host">
          <IconButton
            icon="more"
            label={t('common.more')}
            expanded={menuOpen}
            haspopup="menu"
            onclick={() => (menuOpen = !menuOpen)}
          />
          <Menu
            open={menuOpen}
            items={menuItems}
            label={t('common.more')}
            onclose={() => (menuOpen = false)}
          />
        </div>
      </div>
      <p class="dev-caption" aria-live="polite">{actionMessage}</p>
    </section>

    <section>
      <h2 class="dev-section-title">Dialog and ConfirmDialog</h2>
      <div class="dev-row">
        <Button variant="primary" onclick={() => (activeDialog = 'md')}>Open dialog</Button>
        <Button variant="secondary" onclick={() => (activeDialog = 'lg')}>Open large dialog</Button>
        <Button variant="danger" onclick={() => (activeDialog = 'confirm')}
          >Open confirm dialog</Button
        >
      </div>
    </section>

    <section>
      <h2 class="dev-section-title">Toast and ToastRegion</h2>
      <div class="dev-row">
        <Button variant="secondary" onclick={resetToasts}>Reset toasts</Button>
      </div>
    </section>
  </main>

  <ToastRegion {toasts} />

  <Dialog
    open={activeDialog === 'md'}
    title={t('add.title')}
    size="md"
    onclose={() => (activeDialog = 'none')}
  >
    <Field label={t('add.linkLabel')} forId="dev-dialog-link" hint={t('add.linkHint')}>
      {#snippet children(field)}
        <Input
          id="dev-dialog-link"
          value={inputValue}
          placeholder={t('add.linkPlaceholder')}
          mono
          describedBy={field.describedBy}
          oninput={(event) => (inputValue = event.currentTarget.value)}
        />
      {/snippet}
    </Field>
    {#snippet footer()}
      <Button variant="secondary" onclick={() => (activeDialog = 'none')}>
        {t('common.cancel')}
      </Button>
      <Button variant="primary" onclick={() => (activeDialog = 'none')}>{t('add.submit')}</Button>
    {/snippet}
  </Dialog>

  <Dialog
    open={activeDialog === 'lg'}
    title={t('folder.title')}
    size="lg"
    onback={() => (activeDialog = 'md')}
    onclose={() => (activeDialog = 'none')}
    backdropClosable
  >
    <Field label={t('folder.pathLabel', { host: 'homeserver' })} forId="dev-dialog-path">
      {#snippet children(field)}
        <Input id="dev-dialog-path" value="/home/sam" mono describedBy={field.describedBy} />
      {/snippet}
    </Field>
    {#snippet footer()}
      <Button variant="secondary" onclick={() => (activeDialog = 'none')}>
        {t('common.cancel')}
      </Button>
      <Button variant="primary" onclick={() => (activeDialog = 'none')}>{t('folder.use')}</Button>
    {/snippet}
  </Dialog>

  <ConfirmDialog
    open={activeDialog === 'confirm'}
    title={t('remove.title')}
    body={t('remove.bodyUnfinished', { name: 'blender-5.1.0-linux-x64.tar.xz' })}
    confirmLabel={removeConfirmLabel}
    confirmVariant="danger"
    checkbox={{
      label: t('remove.deletePartial'),
      checked: true,
      hintChecked: t('remove.deleteHint', {
        size: '264.9 MiB',
        path: '/home/sam/Downloads',
      }),
      hintUnchecked: t('remove.keepHint', { path: '/home/sam/Downloads' }),
      onChange: (value) => (confirmDeleteFiles = value),
    }}
    onconfirm={() => (activeDialog = 'none')}
    oncancel={() => (activeDialog = 'none')}
  />
</div>

<style>
  .dev-page {
    max-width: calc(var(--size-content) + 2 * var(--space-4));
    margin: 0 auto;
    padding: var(--space-4);
  }
  .dev-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    margin-bottom: var(--space-8);
  }
  .dev-title {
    font-size: var(--text-xl);
    line-height: var(--leading-xl);
    font-weight: var(--weight-semibold);
  }
  .dev-theme {
    min-width: 15rem;
  }
  .dev-gallery {
    display: grid;
    gap: var(--space-8);
    padding-bottom: var(--space-16);
  }
  .dev-section-title {
    font-size: var(--text-xl);
    line-height: var(--leading-xl);
    margin-bottom: var(--space-4);
  }
  .dev-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3);
    margin-bottom: var(--space-4);
  }
  .dev-item {
    display: grid;
    gap: var(--space-1);
    justify-items: start;
  }
  .dev-item--wide {
    width: 100%;
    justify-items: stretch;
  }
  .dev-caption {
    font-size: var(--text-xs);
    line-height: var(--leading-xs);
    color: var(--color-text-2);
  }
  .dev-columns {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-5);
    max-width: 28rem;
    margin-bottom: var(--space-4);
  }
  .dev-stack {
    display: grid;
    gap: var(--space-4);
    max-width: 36rem;
  }
  .dev-menu-host {
    position: relative;
    display: inline-flex;
  }
  @media (min-width: 640px) {
    .dev-page {
      padding: var(--space-6) var(--space-4);
    }
    .dev-columns {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>

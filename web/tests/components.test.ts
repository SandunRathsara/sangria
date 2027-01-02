import fs from 'node:fs';
import path from 'node:path';
import { createRawSnippet } from 'svelte';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  setup,
  waitFor,
  within,
} from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AddDialog from '../src/components/AddDialog.svelte';
import Button from '../src/components/Button.svelte';
import Checkbox from '../src/components/Checkbox.svelte';
import ConfirmDialog from '../src/components/ConfirmDialog.svelte';
import Dialog from '../src/components/Dialog.svelte';
import EmptyState from '../src/components/EmptyState.svelte';
import Field from '../src/components/Field.svelte';
import FileList from '../src/components/FileList.svelte';
import Icon from '../src/components/Icon.svelte';
import IconButton from '../src/components/IconButton.svelte';
import Input from '../src/components/Input.svelte';
import LinkInput from '../src/components/LinkInput.svelte';
import Menu, { type MenuItem } from '../src/components/Menu.svelte';
import Notice from '../src/components/Notice.svelte';
import PreviewCard from '../src/components/PreviewCard.svelte';
import Segmented from '../src/components/Segmented.svelte';
import Switch from '../src/components/Switch.svelte';
import Toast from '../src/components/Toast.svelte';
import ToastRegion from '../src/components/ToastRegion.svelte';
import type { Download, DownloadFile, Location, Probe, ProbeFile } from '../src/lib/api/types';
import { formatBytes } from '../src/lib/format';
import { t } from '../src/lib/strings';
import { downloadsStore } from '../src/lib/stores/downloads.svelte';
import { locationsStore } from '../src/lib/stores/locations.svelte';
import { probesStore } from '../src/lib/stores/probes.svelte';
import { toastsStore } from '../src/lib/stores/toasts.svelte';
import DevComponents from '../src/routes/DevComponents.svelte';

// Vitest resolves `svelte` to the server build under Node conditions. Use the
// client build and initialise DOM operations so components can mount in jsdom.
import '../node_modules/svelte/src/internal/init-operations.js';
// @ts-expect-error Svelte client entry has no published declaration file.
vi.mock('svelte', async () => await import('../node_modules/svelte/src/index-client.js'));

function labelSnippet(html: string) {
  return createRawSnippet(() => ({ render: () => html }));
}

beforeEach(async () => {
  await setup();
});

afterEach(async () => {
  await act();
  cleanup();
});

describe('Icon', () => {
  it('renders a sprite reference with aria-hidden and size classes', () => {
    const { container, unmount } = render(Icon, { props: { name: 'loc-download' } });
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.classList.contains('icon')).toBe(true);
    expect(svg?.querySelector('use')?.getAttribute('href')).toBe('#i-loc-download');
    expect(svg?.classList.contains('icon--sm')).toBe(false);
    expect(svg?.classList.contains('icon--lg')).toBe(false);
    unmount();

    const small = render(Icon, { props: { name: 'pause', size: 'sm' } });
    expect(small.container.querySelector('svg')?.classList.contains('icon--sm')).toBe(true);
    small.unmount();

    const large = render(Icon, { props: { name: 'pause', size: 'lg', spin: true } });
    const largeSvg = large.container.querySelector('svg');
    expect(largeSvg?.classList.contains('icon--lg')).toBe(true);
    expect(largeSvg?.classList.contains('icon--spin')).toBe(true);
  });
});

describe('Button', () => {
  it('renders all five variants', () => {
    for (const variant of ['primary', 'secondary', 'ghost', 'danger', 'danger-quiet'] as const) {
      const { unmount } = render(Button, {
        props: { variant, children: labelSnippet('<span>Go</span>') },
      });
      const button = screen.getByRole('button', { name: 'Go' });
      expect(button.classList.contains('button')).toBe(true);
      expect(button.classList.contains(`button--${variant}`)).toBe(true);
      unmount();
    }
  });

  it('calls onclick and ignores clicks while busy', async () => {
    const onclick = vi.fn();
    const { unmount } = render(Button, {
      props: { onclick, icon: 'plus', children: labelSnippet('<span>Start</span>') },
    });
    const button = screen.getByRole('button', { name: 'Start' });
    expect(button.querySelector('use')?.getAttribute('href')).toBe('#i-plus');
    await fireEvent.click(button);
    expect(onclick).toHaveBeenCalledTimes(1);
    unmount();

    const busyClick = vi.fn();
    render(Button, {
      props: {
        busy: true,
        icon: 'plus',
        onclick: busyClick,
        children: labelSnippet('<span>Start</span>'),
      },
    });
    const busyButton = screen.getByRole('button', { name: 'Start' });
    expect(busyButton.getAttribute('aria-busy')).toBe('true');
    expect(busyButton.querySelector('use')?.getAttribute('href')).toBe('#i-spinner');
    await fireEvent.click(busyButton);
    expect(busyClick).not.toHaveBeenCalled();
  });
});

describe('IconButton', () => {
  it('has an aria-label and forwards expanded and haspopup', () => {
    render(IconButton, {
      props: {
        icon: 'more',
        label: 'List actions',
        expanded: true,
        haspopup: 'menu',
      },
    });
    const button = screen.getByRole('button', { name: 'List actions' });
    expect(button.getAttribute('aria-label')).toBe('List actions');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
  });
});

describe('Notice', () => {
  it('sets role alert only on danger', () => {
    const info = render(Notice, { props: { tone: 'info', title: 'Info' } });
    expect(info.container.querySelector('.notice')?.getAttribute('role')).toBeNull();
    info.unmount();

    const warning = render(Notice, { props: { tone: 'warning', title: 'Warning' } });
    expect(warning.container.querySelector('.notice')?.getAttribute('role')).toBeNull();
    warning.unmount();

    render(Notice, { props: { tone: 'danger', title: 'Failed', detail: 'Reason' } });
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Failed');
    expect(alert.textContent).toContain('Reason');
    expect(alert.querySelector('use')?.getAttribute('href')).toBe('#i-error');
  });
});

describe('Switch', () => {
  it('exposes role switch and toggles on click', async () => {
    const onchange = vi.fn();
    const { rerender } = render(Switch, {
      props: { checked: false, label: 'Notify me', hint: 'Hint', onchange },
    });
    const control = screen.getByRole('switch', { name: 'Notify me' });
    expect(control.getAttribute('aria-checked')).toBe('false');
    await fireEvent.click(control);
    expect(onchange).toHaveBeenCalledWith(true);

    await rerender({ checked: true, label: 'Notify me', hint: 'Hint', onchange });
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    await fireEvent.click(screen.getByRole('switch'));
    expect(onchange).toHaveBeenLastCalledWith(false);
  });

  it('ignores clicks when disabled', async () => {
    const onchange = vi.fn();
    render(Switch, {
      props: { checked: false, disabled: true, label: 'Notify me', onchange },
    });
    const control = screen.getByRole('switch', { name: 'Notify me' });
    expect((control as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.click(control);
    expect(onchange).not.toHaveBeenCalled();
  });
});

describe('Checkbox', () => {
  it('toggles the native checkbox and renders its hint', async () => {
    const onchange = vi.fn();
    render(Checkbox, {
      props: {
        checked: false,
        label: 'Also delete partial files',
        hint: 'Deletes 264.9 MiB from /home/sam/Downloads.',
        onchange,
      },
    });
    const input = screen.getByRole('checkbox', { name: /Also delete partial files/ });
    expect((input as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText('Deletes 264.9 MiB from /home/sam/Downloads.')).toBeTruthy();
    const describedBy = input.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy ?? '')?.textContent).toContain('Deletes');

    await fireEvent.click(input);
    expect(onchange).toHaveBeenCalledWith(true);
    expect((input as HTMLInputElement).checked).toBe(true);
  });
});

describe('Segmented', () => {
  const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
    { value: 'c', label: 'Gamma' },
  ];

  it('uses roving tabindex and changes value with arrow keys, Home and End', async () => {
    const onchange = vi.fn();
    const { rerender } = render(Segmented, {
      props: { label: 'Choice', options, value: 'b', onchange },
    });
    let radios = screen.getAllByRole('radio');
    expect(radios[0].getAttribute('tabindex')).toBe('-1');
    expect(radios[1].getAttribute('tabindex')).toBe('0');
    expect(radios[2].getAttribute('tabindex')).toBe('-1');
    expect(radios[1].getAttribute('aria-checked')).toBe('true');

    await fireEvent.keyDown(radios[1], { key: 'ArrowRight' });
    expect(onchange).toHaveBeenLastCalledWith('c');
    await rerender({ value: 'c' });

    radios = screen.getAllByRole('radio');
    expect(radios[2].getAttribute('tabindex')).toBe('0');
    await fireEvent.keyDown(radios[2], { key: 'Home' });
    expect(onchange).toHaveBeenLastCalledWith('a');
    await rerender({ value: 'a' });

    radios = screen.getAllByRole('radio');
    await fireEvent.keyDown(radios[0], { key: 'End' });
    expect(onchange).toHaveBeenLastCalledWith('c');
    await rerender({ value: 'c' });

    radios = screen.getAllByRole('radio');
    await fireEvent.keyDown(radios[2], { key: 'ArrowLeft' });
    expect(onchange).toHaveBeenLastCalledWith('b');
  });
});

describe('Menu', () => {
  function menuItems(onselect: (id: string) => void): MenuItem[] {
    return [
      { kind: 'item', id: 'one', label: 'One', onselect: () => onselect('one') },
      { kind: 'item', id: 'two', label: 'Two', onselect: () => onselect('two') },
      { kind: 'separator' },
      {
        kind: 'item',
        id: 'disabled',
        label: 'Disabled',
        disabled: true,
        onselect: () => onselect('disabled'),
      },
      {
        kind: 'item',
        id: 'three',
        label: 'Three',
        danger: true,
        onselect: () => onselect('three'),
      },
    ];
  }

  it('wraps with ArrowDown and ArrowUp and closes on Escape', async () => {
    const onclose = vi.fn();
    const onselect = vi.fn();
    render(Menu, { props: { open: true, items: menuItems(onselect), onclose, label: 'Actions' } });
    await waitFor(() => {
      expect(document.activeElement?.textContent?.trim()).toBe('One');
    });

    await fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent?.trim()).toBe('Two');
    await fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent?.trim()).toBe('Three');
    await fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent?.trim()).toBe('One');
    await fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowUp' });
    expect(document.activeElement?.textContent?.trim()).toBe('Three');

    await fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' });
    expect(onclose).toHaveBeenCalledTimes(1);
  });

  it('calls onselect and onclose when an item is chosen', async () => {
    const onclose = vi.fn();
    const onselect = vi.fn();
    render(Menu, { props: { open: true, items: menuItems(onselect), onclose, label: 'Actions' } });
    const items = screen.getAllByRole('menuitem');
    await fireEvent.click(items[1]);
    expect(onselect).toHaveBeenCalledWith('two');
    expect(onclose).toHaveBeenCalledTimes(1);
  });

  it('closes on a click outside', async () => {
    const onclose = vi.fn();
    render(Menu, {
      props: { open: true, items: menuItems(vi.fn()), onclose, label: 'Actions' },
    });
    await fireEvent.mouseDown(document.body);
    expect(onclose).toHaveBeenCalledTimes(1);
  });
});

describe('Dialog and ConfirmDialog', () => {
  it('renders role dialog, closes on Escape and restores focus', async () => {
    const opener = document.createElement('button');
    opener.textContent = 'Open';
    document.body.appendChild(opener);
    opener.focus();

    const onclose = vi.fn();
    const { rerender, unmount } = render(Dialog, {
      props: {
        open: true,
        title: 'Add download',
        onclose,
        children: labelSnippet('<p>Body</p>'),
        footer: labelSnippet('<button class="button" type="button">Cancel</button>'),
      },
    });
    const dialog = await screen.findByRole('dialog', { name: 'Add download' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('tabindex')).toBe('-1');
    expect(document.body.classList.contains('dialog-open')).toBe(true);

    await fireEvent.keyDown(document, { key: 'Escape' });
    expect(onclose).toHaveBeenCalledTimes(1);

    await rerender({ open: false });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.classList.contains('dialog-open')).toBe(false);
    expect(document.activeElement).toBe(opener);
    unmount();
    opener.remove();
  });

  it('renders ConfirmDialog as alertdialog, focuses Cancel and updates the checkbox hint', async () => {
    const oncancel = vi.fn();
    const onconfirm = vi.fn();
    const onChange = vi.fn();
    const { rerender } = render(ConfirmDialog, {
      props: {
        open: true,
        title: 'Remove download?',
        body: '“file.zip” is not finished.',
        confirmLabel: 'Remove and delete files',
        checkbox: {
          label: 'Also delete partial files',
          checked: true,
          hintChecked: 'Deletes 264.9 MiB. This cannot be undone.',
          hintUnchecked: 'Files stay in /home/sam/Downloads.',
          onChange,
        },
        onconfirm,
        oncancel,
      },
    });
    const dialog = await screen.findByRole('alertdialog', { name: 'Remove download?' });
    const describedBy = dialog.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy ?? '')?.textContent).toContain('not finished');
    expect(screen.getByText('Deletes 264.9 MiB. This cannot be undone.')).toBeTruthy();

    await waitFor(() => {
      expect(document.activeElement?.textContent?.trim()).toBe(t('common.cancel'));
    });

    const checkbox = screen.getByRole('checkbox', { name: /Also delete partial files/ });
    await fireEvent.click(checkbox);
    expect(onChange).toHaveBeenCalledWith(false);
    expect(screen.queryByText('Deletes 264.9 MiB. This cannot be undone.')).toBeNull();
    expect(screen.getByText('Files stay in /home/sam/Downloads.')).toBeTruthy();

    await fireEvent.keyDown(document, { key: 'Escape' });
    expect(oncancel).toHaveBeenCalled();

    await rerender({ open: false });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('Toast and ToastRegion', () => {
  it('uses role status normally and role alert for danger, with action and dismiss callbacks', async () => {
    const onaction = vi.fn();
    const ondismiss = vi.fn();
    const info = render(Toast, {
      props: {
        tone: 'info',
        title: 'Link copied',
        actionLabel: 'View',
        onaction,
        ondismiss,
      },
    });
    expect(info.container.querySelector('.toast')?.getAttribute('role')).toBe('status');
    await fireEvent.click(screen.getByRole('button', { name: 'View' }));
    expect(onaction).toHaveBeenCalledTimes(1);
    await fireEvent.click(screen.getByRole('button', { name: t('toast.dismiss') }));
    expect(ondismiss).toHaveBeenCalledTimes(1);
    info.unmount();

    render(Toast, {
      props: {
        tone: 'danger',
        title: 'Download failed',
        ondismiss: vi.fn(),
      },
    });
    expect(screen.getByRole('alert').textContent).toContain('Download failed');
  });

  it('renders ToastRegion always in the DOM and invokes callbacks', async () => {
    const ondismiss = vi.fn();
    const onaction = vi.fn();
    const { container } = render(ToastRegion, {
      props: {
        toasts: [
          {
            id: 'danger',
            tone: 'danger',
            title: 'Download failed',
            actionLabel: 'View',
            onaction,
            ondismiss,
          },
        ],
      },
    });
    expect(container.querySelector('.toast-region')).toBeTruthy();
    const alert = screen.getByRole('alert');
    await fireEvent.click(within(alert).getByRole('button', { name: 'View' }));
    expect(onaction).toHaveBeenCalledTimes(1);
    await fireEvent.click(within(alert).getByRole('button', { name: t('toast.dismiss') }));
    expect(ondismiss).toHaveBeenCalledTimes(1);

    const empty = render(ToastRegion, { props: { toasts: [] } });
    expect(empty.container.querySelector('.toast-region')).toBeTruthy();
  });

  it('stacks multiple toasts as a depth-layered deck before region children and expands on click', async () => {
    const onpause = vi.fn();
    const onresume = vi.fn();
    const dismissLatest = vi.fn();
    const { container } = render(ToastRegion, {
      props: {
        toasts: [
          { id: 't-1', tone: 'info', title: 'First removed', ondismiss: vi.fn() },
          { id: 't-2', tone: 'info', title: 'Second removed', ondismiss: vi.fn() },
          { id: 't-3', tone: 'danger', title: 'Action failed', ondismiss: dismissLatest },
        ],
        onpause,
        onresume,
        children: labelSnippet('<div class="update-prompt">Update ready</div>'),
      },
    });
    const region = container.querySelector('.toast-region');
    expect(region).toBeTruthy();
    const stack = region!.querySelector('.toast-stack');
    expect(stack?.getAttribute('data-count')).toBe('3');
    expect(stack?.getAttribute('data-expanded')).toBeNull();

    const items = Array.from(region!.querySelectorAll<HTMLElement>('.toast-stack__item'));
    expect(items.map((el) => el.getAttribute('data-depth'))).toEqual(['2', '1', '0']);
    expect(items[0].hasAttribute('inert')).toBe(true);
    expect(items[1].hasAttribute('inert')).toBe(true);
    expect(items[2].hasAttribute('inert')).toBe(false);

    const titles = Array.from(region!.querySelectorAll('.toast__title')).map((el) =>
      el.textContent?.trim(),
    );
    expect(titles).toEqual(['First removed', 'Second removed', 'Action failed']);
    expect(region!.lastElementChild?.classList.contains('update-prompt')).toBe(true);

    // Clicking the front dismiss button dismisses without toggling expanded state.
    await fireEvent.click(within(items[2]).getByRole('button', { name: t('toast.dismiss') }));
    expect(dismissLatest).toHaveBeenCalledTimes(1);
    expect(stack?.getAttribute('data-expanded')).toBeNull();

    // Clicking the card body expands the stack and pauses auto-dismiss timers.
    await fireEvent.click(within(items[2]).getByText('Action failed'));
    expect(stack?.getAttribute('data-expanded')).toBe('true');
    expect(items.every((el) => !el.hasAttribute('inert'))).toBe(true);
    expect(onpause).toHaveBeenCalledTimes(1);

    // Pressing Escape collapses the stack and resumes timers.
    await fireEvent.keyDown(document, { key: 'Escape' });
    expect(stack?.getAttribute('data-expanded')).toBeNull();
    expect(onresume).toHaveBeenCalledTimes(1);
  });
});

describe('Field, Input and EmptyState', () => {
  it('links Field label with the control and renders hint and error ids', () => {
    const hint = render(Field, {
      props: {
        label: 'Name',
        forId: 'name',
        hint: 'A short name',
        children: labelSnippet('<input id="name" />'),
      },
    });
    expect(hint.container.querySelector('label')?.getAttribute('for')).toBe('name');
    expect(hint.container.querySelector('.field__hint')?.id).toBe('name-hint');
    expect(hint.getByLabelText('Name')).toBeTruthy();
    hint.unmount();

    const error = render(Field, {
      props: {
        label: 'Name',
        forId: 'name',
        error: 'Enter a name',
        children: labelSnippet('<input id="name" />'),
      },
    });
    const errorEl = error.container.querySelector('.field__error');
    expect(errorEl?.id).toBe('name-error');
    expect(errorEl?.textContent).toContain('Enter a name');
    expect(errorEl?.querySelector('use')?.getAttribute('href')).toBe('#i-error');
    expect(error.container.querySelector('.field__hint')).toBeNull();
  });

  it('renders Input invalid and described attributes', () => {
    const { container } = render(Input, {
      props: {
        id: 'name',
        value: 'Movies',
        mono: true,
        invalid: true,
        describedBy: 'name-error',
      },
    });
    const input = container.querySelector('input');
    expect(input?.id).toBe('name');
    expect(input?.classList.contains('input')).toBe(true);
    expect(input?.classList.contains('input--mono')).toBe(true);
    expect(input?.getAttribute('aria-invalid')).toBe('true');
    expect(input?.getAttribute('aria-describedby')).toBe('name-error');
  });

  it('renders EmptyState content and invokes the action', async () => {
    const onaction = vi.fn();
    const { container } = render(EmptyState, {
      props: {
        icon: 'loc-download',
        title: 'No downloads yet',
        body: 'Paste a link to begin.',
        actionLabel: 'Add download',
        actionVariant: 'primary',
        onaction,
      },
    });
    expect(screen.getByRole('heading', { name: 'No downloads yet' })).toBeTruthy();
    expect(screen.getByText('Paste a link to begin.')).toBeTruthy();
    expect(container.querySelector('.empty-state__art use')?.getAttribute('href')).toBe(
      '#i-loc-download',
    );
    await fireEvent.click(screen.getByRole('button', { name: 'Add download' }));
    expect(onaction).toHaveBeenCalledTimes(1);
  });
});

describe('DevComponents gallery', () => {
  it('mounts and opens a dialog from the gallery', async () => {
    render(DevComponents);
    expect(screen.getByRole('heading', { name: 'Component states' })).toBeTruthy();
    expect(document.querySelector('.toast-region')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }));
    expect(await screen.findByRole('dialog', { name: t('add.title') })).toBeTruthy();
  });
});

const MiB = 1024 * 1024;
const GiB = 1024 * 1024 * 1024;

const PREVIEW_LOCATIONS: Location[] = [
  {
    id: 1,
    name: 'Downloads',
    path: '/home/sam/Downloads',
    icon: 'download',
    is_default: true,
    position: 0,
    available: true,
  },
  {
    id: 2,
    name: 'Movies',
    path: '/mnt/media/Movies',
    icon: 'film',
    is_default: false,
    position: 1,
    available: true,
  },
];

function jsonResponse(status: number, body: unknown): Response {
  const text = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    text: async () => text,
  } as unknown as Response;
}

function emptyResponse(status = 204): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    text: async () => '',
  } as unknown as Response;
}

function makePreviewFiles(count: number): ProbeFile[] {
  return Array.from({ length: count }, (_, index) => ({
    index: index + 1,
    path: `Bundle/file-${String(index + 1).padStart(4, '0')}.bin`,
    total_bytes: MiB,
  }));
}

function makePreviewProbe(overrides: Partial<Probe> = {}): Probe {
  const files = overrides.files ?? makePreviewFiles(3);
  const total = files.reduce((sum, file) => sum + file.total_bytes, 0);
  return {
    id: 70,
    status: 'ready',
    kind: 'torrent',
    source: 'bundle.torrent',
    host: null,
    name: 'Bundle',
    total_bytes: total,
    file_count: files.length,
    files,
    peers: null,
    started_at_ms: 1_700_000_000_000,
    error: null,
    duplicate_of: null,
    ...overrides,
  };
}

function makeDownload(overrides: Partial<Download> = {}): Download {
  return {
    id: 91,
    kind: 'http',
    source: 'https://nospace.test/big.iso',
    name: 'big.iso',
    dir: '/home/sam/Downloads',
    path: '/home/sam/Downloads/big.iso',
    location_id: 1,
    location_name: 'Downloads',
    status: 'downloading',
    total_bytes: 500 * MiB,
    completed_bytes: 0,
    speed_bps: 0,
    eta_seconds: null,
    connections: 0,
    seeders: null,
    file_count: 1,
    error: null,
    added_at_ms: 1_700_000_000_000,
    started_at_ms: 1_700_000_001_000,
    finished_at_ms: null,
    ...overrides,
  };
}

interface PreviewOverrides {
  batchMode?: boolean;
  selection?: { kind: 'location'; locationId: number } | { kind: 'dir'; dir: string } | null;
  selectedFiles?: number[] | null;
  starting?: boolean;
  startError?: {
    code: string;
    message: string;
    neededBytes?: number;
    availableBytes?: number;
  } | null;
}

function renderPreview(probe: Probe, overrides: PreviewOverrides = {}) {
  const onStart = vi.fn();
  const onSelectLocation = vi.fn();
  const onOpenOther = vi.fn();
  const onRetry = vi.fn();
  const onCancel = vi.fn();
  const onSelectionChange = vi.fn();
  const baseProps = {
    probe,
    batchMode: overrides.batchMode ?? false,
    locations: PREVIEW_LOCATIONS,
    selection: overrides.selection ?? { kind: 'location' as const, locationId: 1 },
    selectedFiles: overrides.selectedFiles ?? null,
    starting: overrides.starting ?? false,
    startError: overrides.startError ?? null,
    onSelectLocation,
    onOpenOther,
    onStart,
    onSelectionChange,
    onRetry,
    onCancel,
  };
  const utils = render(PreviewCard, { props: baseProps });
  async function applySelection(next: number[] | null): Promise<void> {
    await utils.rerender({ ...baseProps, selectedFiles: next });
  }
  return {
    ...utils,
    onStart,
    onSelectLocation,
    onOpenOther,
    onRetry,
    onCancel,
    onSelectionChange,
    applySelection,
  };
}

function setInputFiles(input: HTMLInputElement, files: File[]): void {
  Object.defineProperty(input, 'files', { value: files, configurable: true });
}

describe('FileList skipped files', () => {
  it('renders skipped rows dimmed with a Skipped badge and no progress bar', () => {
    const files: DownloadFile[] = [
      {
        index: 1,
        path: 'Bundle/skip.bin',
        total_bytes: 2 * MiB,
        completed_bytes: 2 * MiB,
        selected: false,
      },
      {
        index: 2,
        path: 'Bundle/keep.bin',
        total_bytes: 2 * MiB,
        completed_bytes: 2 * MiB,
        selected: true,
      },
      {
        index: 3,
        path: 'Bundle/plain.bin',
        total_bytes: 2 * MiB,
        completed_bytes: MiB,
      },
    ];
    const { container } = render(FileList, {
      props: { files, downloadStatus: 'downloading' },
    });
    const items = container.querySelectorAll('.file-list__item');
    expect(items).toHaveLength(3);
    expect(items[0]?.getAttribute('data-skipped')).toBe('true');
    expect(items[0]?.textContent).toContain(t('detail.fileSkipped'));
    expect(items[0]?.querySelector('.progress')).toBeNull();
    expect(items[0]?.querySelector('.file-list__percent')).toBeNull();
    expect(items[0]?.querySelector('.badge')).toBeTruthy();
    expect(items[1]?.getAttribute('data-skipped')).toBeNull();
    expect(items[1]?.querySelector('.progress')?.getAttribute('data-state')).toBe('completed');
    expect(items[1]?.textContent).toContain(t('detail.fileDone'));
    expect(items[1]?.textContent).not.toContain(t('detail.fileSkipped'));
    expect(items[2]?.getAttribute('data-skipped')).toBeNull();
    expect(items[2]?.querySelector('.progress')?.getAttribute('data-state')).toBe('downloading');
    expect(items[2]?.textContent).not.toContain(t('detail.fileSkipped'));
  });
});

describe('PreviewCard selective files and space recovery', () => {
  beforeEach(() => {
    probesStore.reset();
    locationsStore.reset();
    downloadsStore.reset();
    toastsStore.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(['torrent', 'magnet'] as const)(
    'renders selectable checkboxes and selection controls for ready %s probes',
    async (kind) => {
      const probe = makePreviewProbe({
        kind,
        host: kind === 'magnet' ? null : null,
        peers: kind === 'magnet' ? 14 : null,
      });
      const { onStart, onSelectionChange, applySelection } = renderPreview(probe);
      expect(screen.getByText(t(`kind.${kind}`))).toBeTruthy();
      const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
      expect(boxes).toHaveLength(3);
      expect(boxes.every((box) => box.checked)).toBe(true);
      expect(screen.getByRole('article').textContent).toContain(
        t('preview.selectedCount', {
          selected: 3,
          total: 3,
          size: formatBytes(3 * MiB),
        }),
      );
      expect(screen.getByText(t('preview.pieceBoundaryNote'))).toBeTruthy();

      await fireEvent.click(screen.getByRole('button', { name: t('preview.selectNone') }));
      expect(onSelectionChange).toHaveBeenLastCalledWith([]);
      await applySelection([]);
      expect(boxes.every((box) => !box.checked)).toBe(true);
      expect(screen.getByText(t('preview.selectAtLeastOne'))).toBeTruthy();
      const start = screen.getByRole('button', { name: t('add.start') }) as HTMLButtonElement;
      expect(start.disabled).toBe(true);

      await fireEvent.click(screen.getByRole('button', { name: t('preview.selectAll') }));
      expect(onSelectionChange).toHaveBeenLastCalledWith(null);
      await applySelection(null);
      expect(boxes.every((box) => box.checked)).toBe(true);
      expect(screen.queryByText(t('preview.selectAtLeastOne'))).toBeNull();
      expect(start.disabled).toBe(false);

      await fireEvent.click(start);
      expect(onStart).toHaveBeenLastCalledWith(null, null, false);
    },
  );

  it('passes only selected 1-based file indexes and supports shift-click ranges', async () => {
    const probe = makePreviewProbe();
    const first = renderPreview(probe);
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    await fireEvent.click(boxes[1]);
    expect(first.onSelectionChange).toHaveBeenLastCalledWith([1, 3]);
    await first.applySelection([1, 3]);
    expect(boxes.map((box) => box.checked)).toEqual([true, false, true]);
    await fireEvent.click(screen.getByRole('button', { name: t('add.start') }));
    expect(first.onStart).toHaveBeenLastCalledWith(null, [1, 3], false);
    first.unmount();

    const second = renderPreview(makePreviewProbe({ id: 71 }));
    let rangeBoxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    await fireEvent.click(screen.getByRole('button', { name: t('preview.selectNone') }));
    await second.applySelection([]);
    rangeBoxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    await fireEvent.click(rangeBoxes[0]);
    await second.applySelection([1]);
    await fireEvent.click(rangeBoxes[2], { shiftKey: true });
    expect(second.onSelectionChange).toHaveBeenLastCalledWith(null);
    await second.applySelection(null);
    expect(rangeBoxes.map((box) => box.checked)).toEqual([true, true, true]);
    await fireEvent.click(rangeBoxes[1]);
    await second.applySelection([1, 3]);
    await fireEvent.click(rangeBoxes[0], { shiftKey: true });
    expect(second.onSelectionChange).toHaveBeenLastCalledWith([3]);
    await second.applySelection([3]);
    expect(rangeBoxes.map((box) => box.checked)).toEqual([false, false, true]);
  });

  it('computes filtered shift-ranges over visible rows and falls back when the anchor is filtered out', async () => {
    const files = Array.from({ length: 10 }, (_, index) => ({
      index: index + 1,
      path: `Bundle/${String(index + 1).padStart(2, '0')}-${index % 2 === 0 ? 'keep' : 'other'}.bin`,
      total_bytes: MiB,
    }));
    const view = renderPreview(makePreviewProbe({ files, file_count: 10 }));
    const filter = screen.getByLabelText(t('preview.filterFiles')) as HTMLInputElement;
    await fireEvent.input(filter, { target: { value: 'keep' } });
    await fireEvent.click(screen.getByRole('button', { name: t('preview.selectNone') }));
    await view.applySelection([]);
    let visible = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(visible).toHaveLength(5);
    await fireEvent.click(visible[0]);
    await view.applySelection([1]);
    await fireEvent.click(visible[2], { shiftKey: true });
    expect(view.onSelectionChange).toHaveBeenLastCalledWith([1, 3, 5]);
    await view.applySelection([1, 3, 5]);
    visible = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(visible.map((box) => box.checked)).toEqual([true, true, true, false, false]);

    await fireEvent.input(filter, { target: { value: 'other' } });
    const otherVisible = screen.getAllByRole('checkbox') as HTMLInputElement[];
    await fireEvent.click(otherVisible[0], { shiftKey: true });
    expect(view.onSelectionChange).toHaveBeenLastCalledWith([1, 2, 3, 5]);
    await view.applySelection([1, 2, 3, 5]);
    await fireEvent.input(filter, { target: { value: '' } });
    const all = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(all.map((box) => box.checked)).toEqual([
      true,
      true,
      true,
      false,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it('shows the filter input only above eight files and filters visible rows', async () => {
    const eight = renderPreview(makePreviewProbe({ files: makePreviewFiles(8), file_count: 8 }));
    expect(screen.queryByLabelText(t('preview.filterFiles'))).toBeNull();
    eight.unmount();

    renderPreview(makePreviewProbe({ id: 72, files: makePreviewFiles(9), file_count: 9 }));
    const filter = screen.getByLabelText(t('preview.filterFiles')) as HTMLInputElement;
    expect(filter.getAttribute('placeholder')).toBe(t('preview.filterFiles'));
    expect(screen.getAllByRole('checkbox')).toHaveLength(9);
    await fireEvent.input(filter, { target: { value: 'file-0009' } });
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: /file-0009\.bin/ })).toBeTruthy();
  });

  it('renders the too-many-files note and omits select_files above 1000 files', async () => {
    const probe = makePreviewProbe({
      files: makePreviewFiles(10),
      file_count: 1500,
      total_bytes: 1500 * MiB,
    });
    const { onStart } = renderPreview(probe);
    expect(screen.getByText(t('preview.tooManyFilesNote', { count: 1500 }))).toBeTruthy();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    await fireEvent.click(screen.getByRole('button', { name: t('add.start') }));
    expect(onStart).toHaveBeenLastCalledWith(null, null, false);
  });

  it('handles insufficient_space with Pick another location and Start anyway', async () => {
    const message = t('startError.insufficient_space', {
      needed: formatBytes(5 * GiB),
      available: formatBytes(GiB),
    });
    const { onStart, applySelection } = renderPreview(makePreviewProbe(), {
      startError: {
        code: 'insufficient_space',
        message,
        neededBytes: 5 * GiB,
        availableBytes: GiB,
      },
    });
    expect(screen.getByRole('article').textContent).toContain(message);
    const boxes = screen.getAllByRole('checkbox');
    await fireEvent.click(boxes[1]);
    await applySelection([1, 3]);
    const startAnyway = screen.getByRole('button', { name: t('preview.startAnyway') });
    await fireEvent.click(startAnyway);
    expect(onStart).toHaveBeenLastCalledWith(null, [1, 3], true);

    await fireEvent.click(screen.getByRole('button', { name: t('startError.pickAnother') }));
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Downloads' }));
  });

  it('expands compact batch location chips and focuses the selected chip', async () => {
    renderPreview(makePreviewProbe(), {
      batchMode: true,
      selection: { kind: 'location', locationId: 2 },
      startError: {
        code: 'insufficient_space',
        message: t('startError.insufficient_space', {
          needed: formatBytes(5 * GiB),
          available: formatBytes(GiB),
        }),
      },
    });
    expect(screen.queryByRole('radio', { name: 'Movies' })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: t('startError.pickAnother') }));
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Movies' })).toBeTruthy();
    });
    expect(screen.getByRole('radio', { name: 'Movies' }).getAttribute('tabindex')).toBe('0');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Movies' }));
  });
});

describe('AddDialog and LinkInput torrent upload', () => {
  beforeEach(() => {
    probesStore.reset();
    locationsStore.reset();
    downloadsStore.reset();
    toastsStore.clear();
    locationsStore.replaceAll(PREVIEW_LOCATIONS);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    probesStore.reset();
    locationsStore.reset();
    downloadsStore.reset();
    toastsStore.clear();
  });

  it('uploads a .torrent file via the picker, calls createTorrentProbe and upserts the probe', async () => {
    const probe = makePreviewProbe({ id: 77 });
    const fetchMock = vi.fn(async () => jsonResponse(200, probe));
    vi.stubGlobal('fetch', fetchMock);
    const onTorrentProbes = vi.fn();
    const { container } = render(LinkInput, {
      props: { value: '', onValueChange: vi.fn(), onTorrentProbes },
    });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    // iOS/iPadOS greys out .torrent files in Files when an `accept` filter is set.
    expect(input.hasAttribute('accept')).toBe(false);
    expect(input.multiple).toBe(true);
    expect(screen.getByRole('button', { name: t('add.uploadTorrent') })).toBeTruthy();
    expect(container.textContent).toContain(t('add.dropHint'));

    const bytes = new Uint8Array([100, 52, 58, 105, 110, 102, 111, 101]);
    const file = new File([bytes], 'bundle.torrent', { type: 'application/x-bittorrent' });
    setInputFiles(input, [file]);
    await fireEvent.change(input);

    await waitFor(() => expect(onTorrentProbes).toHaveBeenCalled());
    expect(onTorrentProbes.mock.calls[0]?.[0]).toEqual([probe]);
    expect(onTorrentProbes.mock.calls[0]?.[1]).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calls = fetchMock.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls[0]?.[0]).toBe('/api/probes/torrent');
    const init = calls[0]?.[1];
    if (!init) throw new Error('missing request init');
    expect(init.method).toBe('POST');
    const body = JSON.parse(String(init.body)) as {
      filename: string;
      torrent_base64: string;
    };
    expect(body.filename).toBe('bundle.torrent');
    expect(body.torrent_base64).toBe(btoa(String.fromCharCode(...bytes)));
    expect(probesStore.get(77)?.kind).toBe('torrent');
  });

  it('supports drag-and-drop of .torrent files with a drop-target state', async () => {
    const probe = makePreviewProbe({ id: 78 });
    const fetchMock = vi.fn(async () => jsonResponse(200, probe));
    vi.stubGlobal('fetch', fetchMock);
    const onTorrentProbes = vi.fn();
    const { container } = render(LinkInput, {
      props: { value: '', onValueChange: vi.fn(), onTorrentProbes },
    });
    const root = container.querySelector('.link-input') as HTMLElement;
    const file = new File([new Uint8Array([100, 52, 58, 101, 101])], 'drop.torrent');
    const transfer = { files: [file], types: ['Files'], dropEffect: 'none' };

    const enter = new Event('dragenter', { bubbles: true, cancelable: true });
    Object.defineProperty(enter, 'dataTransfer', { value: transfer });
    await fireEvent(root, enter);
    expect(root.getAttribute('data-dragging')).toBe('true');

    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', { value: transfer });
    await fireEvent(root, drop);
    await waitFor(() => expect(onTorrentProbes).toHaveBeenCalled());
    expect(onTorrentProbes.mock.calls[0]?.[0]).toEqual([probe]);
    expect(root.getAttribute('data-dragging')).toBeNull();
    expect(probesStore.get(78)).toBeTruthy();
  });

  it('rejects files over 4 MiB client-side without calling the API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(LinkInput, {
      props: { value: '', onValueChange: vi.fn() },
    });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([new Uint8Array(4 * MiB + 1)], 'huge.torrent');
    setInputFiles(input, [file]);
    await fireEvent.change(input);
    await waitFor(() => {
      expect(screen.getByText(t('add.torrentTooLarge', { name: 'huge.torrent' }))).toBeTruthy();
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows add.torrentInvalid when the API rejects bad_torrent', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(422, {
        error: { code: 'bad_torrent', message: 'The torrent file is not valid.' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const onTorrentProbes = vi.fn();
    const { container } = render(LinkInput, {
      props: { value: '', onValueChange: vi.fn(), onTorrentProbes },
    });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([new Uint8Array([1, 2, 3])], 'broken.torrent');
    setInputFiles(input, [file]);
    await fireEvent.change(input);
    await waitFor(() => {
      expect(screen.getByText(t('add.torrentInvalid', { name: 'broken.torrent' }))).toBeTruthy();
    });
    expect(onTorrentProbes).not.toHaveBeenCalled();
    expect(probesStore.items).toHaveLength(0);
  });

  it('transitions AddDialog into multi-file preview after torrent upload', async () => {
    const probe = makePreviewProbe({ id: 79 });
    const fetchMock = vi.fn(async () => jsonResponse(200, probe));
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    render(AddDialog, {
      props: { open: true, initialText: '', skipClipboard: true, onClose },
    });
    const dialog = await screen.findByRole('dialog', { name: t('add.title') });
    const input = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([new Uint8Array([100, 52, 58, 101, 101])], 'bundle.torrent');
    setInputFiles(input, [file]);
    await fireEvent.change(input);
    await waitFor(() => {
      expect(screen.getByRole('article', { name: 'Bundle' })).toBeTruthy();
    });
    expect(screen.getByText(t('kind.torrent'))).toBeTruthy();
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  });

  it('keeps rejected torrent errors visible when another upload succeeds', async () => {
    const probe = makePreviewProbe({ id: 80 });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/probes/torrent' && init?.method === 'POST') {
        const body = JSON.parse(String(init.body ?? '{}')) as { filename?: string };
        if (body.filename === 'good.torrent') return jsonResponse(200, probe);
        return jsonResponse(422, {
          error: { code: 'bad_torrent', message: 'The torrent file is not valid.' },
        });
      }
      return jsonResponse(404, { error: { code: 'not_found', message: 'Not found.' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    render(AddDialog, {
      props: { open: true, initialText: '', skipClipboard: true, onClose },
    });
    const dialog = await screen.findByRole('dialog', { name: t('add.title') });
    const input = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    setInputFiles(input, [
      new File([new Uint8Array([100, 52, 58, 101, 101])], 'good.torrent'),
      new File([new Uint8Array([1, 2, 3])], 'broken.torrent'),
      new File([new Uint8Array(4 * MiB + 1)], 'huge.torrent'),
    ]);
    await fireEvent.change(input);
    await waitFor(() => {
      expect(screen.getByRole('article', { name: 'Bundle' })).toBeTruthy();
    });
    expect(dialog.textContent).toContain(t('add.skipped'));
    expect(screen.getByText(t('add.torrentInvalid', { name: 'broken.torrent' }))).toBeTruthy();
    expect(screen.getByText(t('add.torrentTooLarge', { name: 'huge.torrent' }))).toBeTruthy();
    expect(probesStore.get(80)).toBeTruthy();
  });

  it('discards an in-flight torrent probe when the dialog closes', async () => {
    const probe = makePreviewProbe({ id: 81 });
    let resolveTorrent: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/probes/torrent' && init?.method === 'POST') {
        return new Promise<Response>((resolve) => {
          resolveTorrent = resolve;
        });
      }
      if (url === '/api/probes/81' && init?.method === 'DELETE') {
        return Promise.resolve(emptyResponse());
      }
      return Promise.resolve(
        jsonResponse(404, { error: { code: 'not_found', message: 'Not found.' } }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    render(AddDialog, {
      props: { open: true, initialText: '', skipClipboard: true, onClose },
    });
    const dialog = await screen.findByRole('dialog', { name: t('add.title') });
    const input = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    setInputFiles(input, [new File([new Uint8Array([1, 2, 3])], 'slow.torrent')]);
    await fireEvent.change(input);
    await waitFor(() => expect(resolveTorrent).toBeDefined());
    await fireEvent.click(within(dialog).getByRole('button', { name: t('common.close') }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    if (!resolveTorrent) throw new Error('upload was not started');
    resolveTorrent(jsonResponse(200, probe));
    await waitFor(() => {
      const deleteCall = fetchMock.mock.calls.find(
        (call) =>
          call[0] === '/api/probes/81' && (call[1] as RequestInit | undefined)?.method === 'DELETE',
      );
      expect(deleteCall).toBeTruthy();
    });
    expect(probesStore.get(81)).toBeUndefined();
  });

  it('does not let a stale torrent upload hijack a reopened session', async () => {
    const oldProbe = makePreviewProbe({ id: 82, name: 'Old Bundle' });
    const newProbe = makePreviewProbe({
      id: 83,
      kind: 'http',
      source: 'https://example.com/new.zip',
      host: 'example.com',
      name: 'new.zip',
      files: [],
      file_count: 1,
      total_bytes: MiB,
      peers: null,
    });
    let resolveOld: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (url === '/api/probes/torrent' && method === 'POST') {
        return new Promise<Response>((resolve) => {
          resolveOld = resolve;
        });
      }
      if (url === '/api/probes/82' && method === 'DELETE') {
        return Promise.resolve(emptyResponse());
      }
      if (url === '/api/probes' && method === 'POST') {
        return Promise.resolve(jsonResponse(200, { probes: [newProbe], rejected: [] }));
      }
      return Promise.resolve(
        jsonResponse(404, { error: { code: 'not_found', message: 'Not found.' } }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    const props = { open: true, initialText: '', skipClipboard: true, onClose };
    const rendered = render(AddDialog, { props });
    let dialog = await screen.findByRole('dialog', { name: t('add.title') });
    const input = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    setInputFiles(input, [new File([new Uint8Array([1])], 'old.torrent')]);
    await fireEvent.change(input);
    await waitFor(() => expect(resolveOld).toBeDefined());

    await rendered.rerender({ ...props, open: false });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await rendered.rerender({
      ...props,
      open: true,
      initialText: 'https://example.com/new.zip',
    });
    dialog = await screen.findByRole('dialog', { name: t('add.title') });
    if (!resolveOld) throw new Error('old upload was not started');
    resolveOld(jsonResponse(200, oldProbe));
    await waitFor(() => {
      const deleteCall = fetchMock.mock.calls.find(
        (call) =>
          call[0] === '/api/probes/82' && (call[1] as RequestInit | undefined)?.method === 'DELETE',
      );
      expect(deleteCall).toBeTruthy();
    });
    expect(screen.queryByRole('article', { name: 'Old Bundle' })).toBeNull();
    expect(probesStore.get(82)).toBeUndefined();

    await fireEvent.click(within(dialog).getByRole('button', { name: t('add.submit') }));
    expect(await screen.findByRole('article', { name: 'new.zip' })).toBeTruthy();
  });

  it('disables Show preview while a torrent upload is in flight', async () => {
    const probe = makePreviewProbe({ id: 84 });
    let resolveTorrent: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/probes/torrent' && init?.method === 'POST') {
        return new Promise<Response>((resolve) => {
          resolveTorrent = resolve;
        });
      }
      return Promise.resolve(
        jsonResponse(404, { error: { code: 'not_found', message: 'Not found.' } }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    render(AddDialog, {
      props: {
        open: true,
        initialText: 'https://example.com/new.zip',
        skipClipboard: true,
        onClose: vi.fn(),
      },
    });
    const dialog = await screen.findByRole('dialog', { name: t('add.title') });
    const input = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    setInputFiles(input, [new File([new Uint8Array([1])], 'slow.torrent')]);
    await fireEvent.change(input);
    await waitFor(() => expect(resolveTorrent).toBeDefined());
    const submit = within(dialog).getByRole('button', {
      name: t('add.submit'),
    }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    await fireEvent.click(submit);
    const textarea = within(dialog).getByLabelText(t('add.linkLabel'));
    await fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });
    expect(fetchMock.mock.calls.some((call) => call[0] === '/api/probes')).toBe(false);
    if (!resolveTorrent) throw new Error('upload was not started');
    resolveTorrent(jsonResponse(200, probe));
    await waitFor(() => {
      expect(screen.getByRole('article', { name: 'Bundle' })).toBeTruthy();
    });
  });

  it('handles .torrent drops anywhere on the AddDialog surface', async () => {
    const probe = makePreviewProbe({ id: 85 });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/probes/torrent' && init?.method === 'POST') {
        return jsonResponse(200, probe);
      }
      return jsonResponse(404, { error: { code: 'not_found', message: 'Not found.' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(AddDialog, {
      props: { open: true, initialText: '', skipClipboard: true, onClose: vi.fn() },
    });
    const dialog = await screen.findByRole('dialog', { name: t('add.title') });
    const file = new File([new Uint8Array([1, 2, 3])], 'surface.torrent');
    const transfer = { files: [file], types: ['Files'] };
    const over = new Event('dragover', { bubbles: true, cancelable: true });
    Object.defineProperty(over, 'dataTransfer', { value: transfer });
    await fireEvent(dialog, over);
    expect(over.defaultPrevented).toBe(true);

    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', { value: transfer });
    await fireEvent(dialog, drop);
    expect(drop.defaultPrevented).toBe(true);
    await waitFor(() => {
      expect(screen.getByRole('article', { name: 'Bundle' })).toBeTruthy();
    });
  });

  it('calls preventDefault for file drags while an upload is in flight', async () => {
    const probe = makePreviewProbe({ id: 86 });
    let resolveTorrent: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/probes/torrent' && init?.method === 'POST') {
        return new Promise<Response>((resolve) => {
          resolveTorrent = resolve;
        });
      }
      return Promise.resolve(
        jsonResponse(404, { error: { code: 'not_found', message: 'Not found.' } }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(LinkInput, {
      props: { value: '', onValueChange: vi.fn() },
    });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([new Uint8Array([1])], 'slow.torrent');
    setInputFiles(input, [file]);
    await fireEvent.change(input);
    await waitFor(() => expect(resolveTorrent).toBeDefined());
    const root = container.querySelector('.link-input') as HTMLElement;
    const over = new Event('dragover', { bubbles: true, cancelable: true });
    Object.defineProperty(over, 'dataTransfer', { value: { files: [file], types: ['Files'] } });
    await fireEvent(root, over);
    expect(over.defaultPrevented).toBe(true);
    if (!resolveTorrent) throw new Error('upload was not started');
    resolveTorrent(jsonResponse(200, probe));
    await waitFor(() => expect(probesStore.get(86)).toBeTruthy());
  });

  it('disables Start all when every ready preview has zero files selected', async () => {
    const first = makePreviewProbe({ id: 87, name: 'First' });
    const second = makePreviewProbe({ id: 88, name: 'Second' });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/probes' && init?.method === 'POST') {
        return jsonResponse(200, { probes: [first, second], rejected: [] });
      }
      return jsonResponse(404, { error: { code: 'not_found', message: 'Not found.' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(AddDialog, {
      props: {
        open: true,
        initialText: 'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567',
        skipClipboard: true,
        onClose: vi.fn(),
      },
    });
    const dialog = await screen.findByRole('dialog', { name: t('add.title') });
    await fireEvent.click(within(dialog).getByRole('button', { name: t('add.submit') }));
    const cards = await waitFor(() => {
      const found = dialog.querySelectorAll('.preview-card');
      expect(found).toHaveLength(2);
      return Array.from(found);
    });
    for (const card of cards) {
      await fireEvent.click(
        within(card as HTMLElement).getByRole('button', { name: t('preview.selectNone') }),
      );
    }
    await waitFor(() => {
      expect(dialog.querySelectorAll('.preview-card').length).toBe(2);
      for (const card of dialog.querySelectorAll('.preview-card')) {
        expect(card.textContent).toContain(
          t('preview.selectedCount', {
            selected: 0,
            total: 3,
            size: formatBytes(0),
          }),
        );
      }
    });
    expect(dialog.querySelector('.dialog__footer-text')?.textContent).toContain(
      t('add.readyCount', { ready: 0, total: 2 }),
    );
    const startAll = within(dialog).getByRole('button', { name: t('add.startAll') });
    expect((startAll as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps preview open on insufficient_space and resubmits with ignore_space_check', async () => {
    const probe = makePreviewProbe({
      id: 90,
      kind: 'http',
      source: 'https://nospace.test/big.iso',
      host: 'nospace.test',
      name: 'big.iso',
      total_bytes: 500 * MiB,
      file_count: 1,
      files: [],
    });
    const downloadRequests: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (url === '/api/probes' && method === 'POST') {
        return jsonResponse(200, { probes: [probe], rejected: [] });
      }
      if (url === '/api/downloads' && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        downloadRequests.push(body);
        if (body.ignore_space_check !== true) {
          return jsonResponse(422, {
            error: {
              code: 'insufficient_space',
              message: 'Not enough free disk space in the target folder.',
              needed_bytes: 5 * GiB,
              available_bytes: GiB,
            },
          });
        }
        return jsonResponse(201, makeDownload({ id: 91 }));
      }
      return jsonResponse(404, { error: { code: 'not_found', message: 'Not found.' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    render(AddDialog, {
      props: {
        open: true,
        initialText: 'https://nospace.test/big.iso',
        skipClipboard: true,
        onClose,
      },
    });
    const dialog = await screen.findByRole('dialog', { name: t('add.title') });
    await fireEvent.click(screen.getByRole('button', { name: t('add.submit') }));
    const card = await screen.findByRole('article', { name: 'big.iso' });
    await fireEvent.click(within(card).getByRole('button', { name: t('add.start') }));
    const expectedMessage = t('startError.insufficient_space', {
      needed: formatBytes(5 * GiB),
      available: formatBytes(GiB),
    });
    await waitFor(() => {
      expect(card.textContent).toContain(expectedMessage);
    });
    expect(within(card).getByRole('button', { name: t('startError.pickAnother') })).toBeTruthy();
    expect(within(card).getByRole('button', { name: t('preview.startAnyway') })).toBeTruthy();
    expect(dialog).toBeTruthy();

    await fireEvent.click(within(card).getByRole('button', { name: t('preview.startAnyway') }));
    await waitFor(() => expect(downloadRequests).toHaveLength(2));
    expect(downloadRequests[1]?.ignore_space_check).toBe(true);
    expect(downloadRequests[1]?.select_files).toBeUndefined();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('renders insufficient_space gracefully when byte details are missing', async () => {
    const probe = makePreviewProbe({
      id: 92,
      kind: 'http',
      source: 'https://nospace.test/missing-bytes.iso',
      host: 'nospace.test',
      name: 'missing-bytes.iso',
      file_count: 1,
      files: [],
    });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (url === '/api/probes' && method === 'POST') {
        return jsonResponse(200, { probes: [probe], rejected: [] });
      }
      if (url === '/api/downloads' && method === 'POST') {
        return jsonResponse(422, {
          error: { code: 'insufficient_space', message: 'Not enough free disk space.' },
        });
      }
      return jsonResponse(404, { error: { code: 'not_found', message: 'Not found.' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(AddDialog, {
      props: {
        open: true,
        initialText: probe.source,
        skipClipboard: true,
        onClose: vi.fn(),
      },
    });
    await screen.findByRole('dialog', { name: t('add.title') });
    await fireEvent.click(screen.getByRole('button', { name: t('add.submit') }));
    const card = await screen.findByRole('article', { name: 'missing-bytes.iso' });
    await fireEvent.click(within(card).getByRole('button', { name: t('add.start') }));
    const expected = t('startError.insufficient_space', {
      needed: t('common.unknown'),
      available: t('common.unknown'),
    });
    await waitFor(() => expect(card.textContent).toContain(expected));
    expect(within(card).getByRole('button', { name: t('preview.startAnyway') })).toBeTruthy();
  });
});

describe('static security constraints (SEC-9)', () => {
  const webRoot = path.resolve(import.meta.dirname, '..');

  function svelteFiles(dir: string): string[] {
    const results: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) results.push(...svelteFiles(full));
      else if (entry.isFile() && entry.name.endsWith('.svelte')) results.push(full);
    }
    return results;
  }

  it('has no inline style attributes in Svelte files or index.html', () => {
    for (const file of svelteFiles(path.join(webRoot, 'src'))) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source, path.relative(webRoot, file)).not.toMatch(/\sstyle\s*=\s*["']/);
    }
    const html = fs.readFileSync(path.join(webRoot, 'index.html'), 'utf8');
    expect(html).not.toMatch(/\sstyle\s*=\s*["']/);
  });

  it('has no inline script tags in index.html and loads theme.js before the module', () => {
    const html = fs.readFileSync(path.join(webRoot, 'index.html'), 'utf8');
    expect(html).not.toMatch(/<script\b(?![^>]*\bsrc=)[^>]*>/i);
    const themeIndex = html.indexOf('<script src="/theme.js"></script>');
    const moduleIndex = html.indexOf('<script type="module"');
    expect(themeIndex).toBeGreaterThan(-1);
    expect(moduleIndex).toBeGreaterThan(themeIndex);
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain('interactive-widget=resizes-content');
    expect(html).toContain('name="theme-color" content="#111113"');
    expect(html).toContain('name="apple-mobile-web-app-status-bar-style" content="default"');
    expect(html).not.toContain('black-translucent');
  });

  it('pins the opaque header in standalone PWA mode and reserves its height', () => {
    const headerCss = fs.readFileSync(
      path.join(webRoot, 'src', 'components', 'AppHeader.svelte'),
      'utf8',
    );
    const appCss = fs.readFileSync(path.join(webRoot, 'src', 'App.svelte'), 'utf8');
    expect(headerCss).toMatch(
      /@media\s*\(display-mode:\s*standalone\)\s*\{[\s\S]*?\.app-header\s*\{[\s\S]*?position:\s*fixed;/,
    );
    expect(appCss).toMatch(
      /@media\s*\(display-mode:\s*standalone\)\s*\{[\s\S]*?\.app\s*\{[\s\S]*?padding-top:\s*calc\(var\(--size-header\)\s*\+\s*var\(--safe-top\)\s*\+\s*1px\);/,
    );
  });

  it('copies tokens.css byte-for-byte unchanged', () => {
    const copied = fs.readFileSync(path.join(webRoot, 'src', 'tokens.css'));
    const source = fs.readFileSync(path.resolve(webRoot, '..', 'docs/design/tokens.css'));
    expect(copied.equals(source)).toBe(true);
  });
});

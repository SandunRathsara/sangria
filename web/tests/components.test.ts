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
import Button from '../src/components/Button.svelte';
import Checkbox from '../src/components/Checkbox.svelte';
import ConfirmDialog from '../src/components/ConfirmDialog.svelte';
import Dialog from '../src/components/Dialog.svelte';
import EmptyState from '../src/components/EmptyState.svelte';
import Field from '../src/components/Field.svelte';
import Icon from '../src/components/Icon.svelte';
import IconButton from '../src/components/IconButton.svelte';
import Input from '../src/components/Input.svelte';
import Menu, { type MenuItem } from '../src/components/Menu.svelte';
import Notice from '../src/components/Notice.svelte';
import Segmented from '../src/components/Segmented.svelte';
import Switch from '../src/components/Switch.svelte';
import Toast from '../src/components/Toast.svelte';
import ToastRegion from '../src/components/ToastRegion.svelte';
import { t } from '../src/lib/strings';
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

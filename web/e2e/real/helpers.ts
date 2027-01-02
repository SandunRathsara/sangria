import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';

export interface E2eEnv {
  daemonUrl: string;
  fixtureUrl: string;
  tmpDir: string;
  configPath: string;
  dataDir: string;
  downloadDir: string;
  daemonBin: string;
  webDir: string;
  daemonPid: string;
  daemonPort: string;
  rpcPort: string;
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

export function e2eEnv(): E2eEnv {
  return {
    daemonUrl: requiredEnv('SANGRIA_E2E_URL').replace(/\/+$/, ''),
    fixtureUrl: requiredEnv('SANGRIA_FIXTURE_URL').replace(/\/+$/, ''),
    tmpDir: requiredEnv('SANGRIA_E2E_TMP'),
    configPath: requiredEnv('SANGRIA_E2E_CONFIG'),
    dataDir: requiredEnv('SANGRIA_E2E_DATA_DIR'),
    downloadDir: requiredEnv('SANGRIA_E2E_DOWNLOAD_DIR'),
    daemonBin: requiredEnv('SANGRIA_E2E_DAEMON_BIN'),
    webDir: requiredEnv('SANGRIA_E2E_WEB_DIR'),
    daemonPid: requiredEnv('SANGRIA_E2E_DAEMON_PID'),
    daemonPort: requiredEnv('SANGRIA_E2E_DAEMON_PORT'),
    rpcPort: requiredEnv('SANGRIA_E2E_RPC_PORT'),
  };
}

export interface PageErrors {
  consoleErrors: string[];
  pageErrors: string[];
}

export function collectErrors(page: Page): PageErrors {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      const location = message.location();
      const where = location.url ? ` (${location.url})` : '';
      consoleErrors.push(message.text() + where);
    }
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  return { consoleErrors, pageErrors };
}

export function expectNoPageErrors(errors: PageErrors, allowedConsoleErrors: RegExp[] = []): void {
  expect(errors.pageErrors).toEqual([]);
  const unexpected = errors.consoleErrors.filter(
    (message) => !allowedConsoleErrors.some((pattern) => pattern.test(message)),
  );
  expect(unexpected).toEqual([]);
}

export async function silenceClipboard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'clipboard', {
      configurable: true,
      get() {
        return {
          readText: async () => '',
          writeText: async () => undefined,
        };
      },
    });
  });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function downloadCard(page: Page, name: string): Locator {
  return page.locator('.download-card').filter({
    has: page.locator('.download-card__name', {
      hasText: new RegExp(`^${escapeRegExp(name)}$`),
    }),
  });
}

export async function openAddDialog(page: Page, baseUrl: string): Promise<Locator> {
  await page.goto(`${baseUrl}/`);
  const addButton = page.locator('.app-header__add');
  await expect(addButton).toBeVisible();
  await expect(addButton).toBeEnabled({ timeout: 15_000 });
  await addButton.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function fillLinks(dialog: Locator, text: string): Promise<void> {
  await dialog.getByLabel('Links').fill(text);
}

export async function showPreview(dialog: Locator): Promise<Locator> {
  await dialog.getByRole('button', { name: 'Show preview' }).click();
  const card = dialog.locator('.preview-card').first();
  await expect(card).toBeVisible();
  return card;
}

export async function startSinglePreview(dialog: Locator): Promise<void> {
  await dialog.getByRole('button', { name: 'Start download' }).click();
  await expect(dialog.page().locator('.dialog-layer')).toHaveCount(0);
}

export async function waitForCardStatus(
  page: Page,
  name: string,
  status: string,
  timeout = 20_000,
): Promise<Locator> {
  const card = downloadCard(page, name);
  await expect(card).toHaveAttribute('data-status', status, { timeout });
  return card;
}

export async function expectFileMatchesPattern(filePath: string, size: number): Promise<void> {
  await expect
    .poll(() => (fs.existsSync(filePath) ? fs.statSync(filePath).size : -1), { timeout: 10_000 })
    .toBe(size);
  const data = fs.readFileSync(filePath);
  expect(data.length).toBe(size);
  const expected = Buffer.alloc(size);
  for (let i = 0; i < size; i += 1) expected[i] = (i * 31 + 17) & 0xff;
  if (!data.equals(expected)) {
    let mismatch = -1;
    for (let i = 0; i < size; i += 1) {
      if (data[i] !== expected[i]) {
        mismatch = i;
        break;
      }
    }
    throw new Error(
      `${filePath} does not match the deterministic pattern at byte ${mismatch}: ` +
        `got ${data[mismatch]}, expected ${expected[mismatch]}`,
    );
  }
}

export async function expectFileAbsent(filePath: string): Promise<void> {
  await expect.poll(() => !fs.existsSync(filePath), { timeout: 5_000 }).toBe(true);
}

export async function fixtureControl(
  fixtureUrl: string,
  body: Record<string, unknown>,
): Promise<void> {
  const response = await fetch(`${fixtureUrl}/__control/flaky`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`fixture control failed with status ${response.status}`);
  }
}

export async function resetFixture(fixtureUrl: string): Promise<void> {
  const response = await fetch(`${fixtureUrl}/__control/reset`, { method: 'POST' });
  if (!response.ok) {
    throw new Error(`fixture reset failed with status ${response.status}`);
  }
}

export interface HealthResponse {
  ok: boolean;
  version: string;
  engine_state: string;
}

export async function fetchHealth(baseUrl: string): Promise<HealthResponse> {
  const response = await fetch(`${baseUrl}/api/health`);
  if (!response.ok) throw new Error(`/api/health returned ${response.status}`);
  return (await response.json()) as HealthResponse;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitForEngineState(
  baseUrl: string,
  expected: string,
  timeoutMs = 15_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = 'no response';
  for (;;) {
    try {
      const health = await fetchHealth(baseUrl);
      last = health.engine_state;
      if (health.engine_state === expected) return;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for engine_state=${expected} (last: ${last})`);
    }
    await sleep(50);
  }
}

export interface IsolatedWorkspace {
  root: string;
  configPath: string;
  dataDir: string;
  downloadDir: string;
  webDir: string;
  daemonPort: number;
  rpcPort: number;
  url: string;
}

interface DaemonExit {
  code: number | null;
  signal: NodeJS.Signals | null;
  error?: Error;
}

export interface IsolatedDaemon {
  workspace: IsolatedWorkspace;
  child: ChildProcess;
  pid: number;
  logs: string[];
  spawnError?: Error;
  exited: Promise<DaemonExit>;
  stopped: boolean;
}

async function freePorts(count: number): Promise<number[]> {
  const servers = await Promise.all(
    Array.from({ length: count }, () => {
      return new Promise<net.Server>((resolve, reject) => {
        const server = net.createServer();
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => resolve(server));
      });
    }),
  );
  const ports = servers.map((server) => {
    const address = server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('Could not allocate a loopback port');
    }
    return address.port;
  });
  await Promise.all(
    servers.map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
        }),
    ),
  );
  return ports;
}

function tomlString(value: string): string {
  return JSON.stringify(value);
}

interface DaemonOptions {
  maxConcurrentDownloads?: number;
  stallTimeoutSeconds?: number;
}

async function createWorkspace(label: string, options: DaemonOptions): Promise<IsolatedWorkspace> {
  const env = e2eEnv();
  fs.mkdirSync(env.tmpDir, { recursive: true });
  const root = fs.mkdtempSync(path.join(env.tmpDir, `${label}-`));
  const dataDir = path.join(root, 'data');
  const downloadDir = path.join(root, 'downloads');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(downloadDir, { recursive: true });
  const [daemonPort, rpcPort] = await freePorts(2);
  if (daemonPort === undefined || rpcPort === undefined) {
    throw new Error('Could not allocate two distinct loopback ports');
  }
  const configPath = path.join(root, 'config.toml');
  const config = [
    '[server]',
    `port = ${daemonPort}`,
    '',
    '[aria2]',
    `rpc_port = ${rpcPort}`,
    options.maxConcurrentDownloads === undefined
      ? ''
      : `max_concurrent_downloads = ${options.maxConcurrentDownloads}`,
    '',
    '[downloads]',
    `default_dir = ${tomlString(downloadDir)}`,
    options.stallTimeoutSeconds === undefined
      ? ''
      : `stall_timeout_seconds = ${options.stallTimeoutSeconds}`,
    '',
    '[push]',
    'enabled = false',
    '',
  ].join('\n');
  fs.writeFileSync(configPath, config, { mode: 0o600 });
  return {
    root,
    configPath,
    dataDir,
    downloadDir,
    webDir: env.webDir,
    daemonPort,
    rpcPort,
    url: `http://127.0.0.1:${daemonPort}`,
  };
}

function spawnDaemonProcess(workspace: IsolatedWorkspace): IsolatedDaemon {
  const env = e2eEnv();
  const childEnv: NodeJS.ProcessEnv = { ...process.env };
  delete childEnv.SANGRIA_PORT;
  childEnv.SANGRIA_CONFIG = workspace.configPath;
  childEnv.SANGRIA_DATA_DIR = workspace.dataDir;
  childEnv.SANGRIA_WEB_DIR = workspace.webDir;
  const child = spawn(env.daemonBin, ['serve'], {
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const logs: string[] = [];
  child.stdout?.on('data', (chunk: Buffer) => logs.push(chunk.toString('utf8')));
  child.stderr?.on('data', (chunk: Buffer) => logs.push(chunk.toString('utf8')));
  const daemon: IsolatedDaemon = {
    workspace,
    child,
    pid: child.pid ?? 0,
    logs,
    exited: Promise.resolve({ code: null, signal: null }),
    stopped: false,
  };
  let settled = false;
  daemon.exited = new Promise<DaemonExit>((resolve) => {
    const finish = (result: DaemonExit) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    child.once('error', (error) => {
      daemon.spawnError = error;
      logs.push(`spawn error: ${error.message}\n`);
      finish({ code: null, signal: null, error });
    });
    child.once('exit', (code, signal) => finish({ code, signal }));
  });
  return daemon;
}

function daemonLogText(daemon: IsolatedDaemon): string {
  return daemon.logs.join('').trim();
}

async function waitForDaemonRunning(daemon: IsolatedDaemon): Promise<void> {
  const deadline = Date.now() + 20_000;
  let last = 'no response';
  for (;;) {
    if (daemon.spawnError) {
      throw new Error(`Isolated daemon failed to spawn: ${daemon.spawnError.message}`);
    }
    if (daemon.child.exitCode !== null || daemon.child.signalCode !== null) {
      throw new Error(`Isolated daemon exited before becoming healthy: ${daemonLogText(daemon)}`);
    }
    try {
      const response = await fetch(`${daemon.workspace.url}/api/health`);
      if (response.ok) {
        const health = (await response.json()) as { ok?: boolean; engine_state?: string };
        if (health.ok === true && health.engine_state === 'running') return;
        last = `engine_state=${String(health.engine_state)}`;
      } else {
        last = `status ${response.status}`;
      }
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    if (Date.now() > deadline) {
      throw new Error(
        `Isolated daemon did not become healthy (last: ${last}): ${daemonLogText(daemon)}`,
      );
    }
    await sleep(100);
  }
}

export async function startDaemonInWorkspace(
  workspace: IsolatedWorkspace,
): Promise<IsolatedDaemon> {
  const daemon = spawnDaemonProcess(workspace);
  try {
    await waitForDaemonRunning(daemon);
  } catch (error) {
    if (daemon.child.exitCode === null && daemon.child.signalCode === null) {
      daemon.child.kill('SIGKILL');
    }
    await daemon.exited;
    throw error;
  }
  return daemon;
}

export async function spawnIsolatedDaemon(
  label: string,
  options: DaemonOptions = {},
): Promise<IsolatedDaemon> {
  const workspace = await createWorkspace(label, options);
  return await startDaemonInWorkspace(workspace);
}

export function listAria2Pids(workspace: IsolatedWorkspace): string[] {
  const pattern = `aria2c.*${workspace.dataDir}`;
  try {
    const output = execFileSync('pgrep', ['-f', pattern], { encoding: 'utf8' });
    return output
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');
  } catch (error) {
    const status = (error as { status?: number }).status;
    if (status === 1) return [];
    throw error;
  }
}

export function killProcesses(pids: string[]): void {
  for (const pid of pids) {
    try {
      process.kill(Number(pid), 'SIGKILL');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
    }
  }
}

export async function waitForNoAria2(
  workspace: IsolatedWorkspace,
  timeoutMs = 5_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const pids = listAria2Pids(workspace);
    if (pids.length === 0) return;
    if (Date.now() > deadline) {
      throw new Error(`aria2c processes still running: ${pids.join(', ')}`);
    }
    await sleep(100);
  }
}

export async function waitForNewAria2Pid(
  workspace: IsolatedWorkspace,
  exclude: string[],
  timeoutMs = 5_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const pids = listAria2Pids(workspace).filter((pid) => !exclude.includes(pid));
    const first = pids[0];
    if (first !== undefined) return first;
    if (Date.now() > deadline) {
      throw new Error('Timed out waiting for a restarted aria2c process');
    }
    await sleep(25);
  }
}

export async function stopIsolatedDaemon(daemon: IsolatedDaemon): Promise<DaemonExit> {
  if (daemon.stopped) return await daemon.exited;
  daemon.stopped = true;
  let result: DaemonExit;
  if (daemon.child.exitCode === null && daemon.child.signalCode === null) {
    daemon.child.kill('SIGTERM');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), 15_000);
    });
    const raced = await Promise.race([daemon.exited.then((exit) => ({ exit }) as const), timeout]);
    if (timer !== undefined) clearTimeout(timer);
    if (raced === 'timeout') {
      daemon.child.kill('SIGKILL');
      await daemon.exited;
      throw new Error(
        `Isolated daemon did not exit after SIGTERM (killed): ${daemonLogText(daemon)}`,
      );
    }
    result = raced.exit;
  } else {
    result = await daemon.exited;
  }
  await waitForNoAria2(daemon.workspace, 5_000);
  return result;
}

export async function stopIsolatedDaemonQuietly(daemon: IsolatedDaemon): Promise<void> {
  try {
    await stopIsolatedDaemon(daemon);
  } catch {
    if (daemon.child.exitCode === null && daemon.child.signalCode === null) {
      daemon.child.kill('SIGKILL');
      await daemon.exited;
    }
    await waitForNoAria2(daemon.workspace, 5_000).catch(() => undefined);
  }
}

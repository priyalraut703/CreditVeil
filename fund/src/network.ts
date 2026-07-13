import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { type Config } from './config.js';
import { currentDir } from './config.js';
import { type Logger } from 'pino';

const CONTAINER_NAMES = ['midnight-node', 'midnight-indexer', 'midnight-proof-server'];

const COMPOSE_DIR = path.resolve(currentDir, '..', '..');
const COMPOSE_FILE = 'standalone.yml';

function dockerCompose(args: string[], options?: { stdio?: 'ignore' | 'inherit' }): void {
  execFileSync('docker', ['compose', '-f', COMPOSE_FILE, ...args], {
    cwd: COMPOSE_DIR,
    stdio: options?.stdio ?? 'ignore',
  });
}

export const isNetworkRunning = (): boolean => {
  try {
    const result = execFileSync(
      'docker',
      ['ps', '--filter', 'status=running', '--format', '{{.Names}}'],
      { encoding: 'utf-8' },
    );
    const running = result.trim().split('\n').filter(Boolean);
    return CONTAINER_NAMES.every((name) => running.includes(name));
  } catch {
    return false;
  }
};

export const freshStart = async (config: Config, logger: Logger): Promise<void> => {
  logger.info('Stopping existing containers...');
  try {
    execFileSync('docker', ['rm', '-f', ...CONTAINER_NAMES], { stdio: 'ignore' });
  } catch {
    // ignore if containers don't exist
  }
  try {
    dockerCompose(['down', '--remove-orphans']);
  } catch {
    // ignore if compose isn't running
  }

  logger.info('Pulling latest images...');
  dockerCompose(['pull'], { stdio: 'inherit' });

  await startNetwork(config, logger);
};

export const startNetwork = async (config: Config, logger: Logger): Promise<void> => {
  logger.info('Starting Midnight standalone network via docker compose...');
  try {
    execFileSync('docker', ['rm', '-f', ...CONTAINER_NAMES], { stdio: 'ignore' });
  } catch {
    // ignore if containers don't exist
  }
  dockerCompose(['up', '-d'], { stdio: 'inherit' });

  logger.info(`Node:         ${config.node}`);
  logger.info(`Indexer:      ${config.indexer}`);
  logger.info(`Indexer WS:   ${config.indexerWS}`);
  logger.info(`Proof Server: ${config.proofServer}`);
  logger.info('Midnight standalone network is running.');
};

export const stopNetwork = async (logger: Logger): Promise<void> => {
  logger.info('Stopping Midnight standalone network...');
  try {
    dockerCompose(['down']);
  } catch {
    // ignore
  }
  logger.info('Network stopped.');
};

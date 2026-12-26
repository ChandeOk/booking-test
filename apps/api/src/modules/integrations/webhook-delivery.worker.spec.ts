import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebhookDeliveriesRepository } from './webhook-deliveries.repository';
import type { WebhookDeliverySender } from './webhook-delivery.sender';
import { WebhookDeliveryWorker } from './webhook-delivery.worker';

describe('WebhookDeliveryWorker', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('waits for the in-flight tick during graceful shutdown', async () => {
    let resolveClaim: ((claimedDeliveries: never[]) => void) | undefined;
    const claimPromise = new Promise<never[]>((resolve) => {
      resolveClaim = resolve;
    });
    const repository = {
      claimDueDeliveries: vi.fn(() => claimPromise),
    } as unknown as WebhookDeliveriesRepository;
    const sender = {} as WebhookDeliverySender;
    const worker = new WebhookDeliveryWorker(repository, sender);

    const tickPromise = worker.runOnce();
    let isDestroyed = false;
    const destroyPromise = worker.onModuleDestroy().then(() => {
      isDestroyed = true;
    });
    await Promise.resolve();
    expect(isDestroyed).toBe(false);

    resolveClaim?.([]);
    await destroyPromise;
    await tickPromise;
    expect(isDestroyed).toBe(true);
  });

  it('logs repository errors during a tick instead of rejecting', async () => {
    const errorLogSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const repository = {
      claimDueDeliveries: vi.fn(async () => {
        throw new Error('database temporarily unavailable');
      }),
    } as unknown as WebhookDeliveriesRepository;
    const worker = new WebhookDeliveryWorker(repository, {} as WebhookDeliverySender);

    await expect(worker.runOnce()).resolves.toBeUndefined();
    expect(repository.claimDueDeliveries).toHaveBeenCalledTimes(1);
    expect(errorLogSpy).toHaveBeenCalledTimes(1);
  });
});

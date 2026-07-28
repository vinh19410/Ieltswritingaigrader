import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { firstValueFrom, toArray } from 'rxjs';
import { PaymentEventService } from './payment-event.service';

function collectUntilComplete(
  service: PaymentEventService,
  orderId: string,
  checkStatus: () => Promise<string>,
) {
  return firstValueFrom(service.subscribe(orderId, checkStatus).pipe(toArray()));
}

describe('PaymentEventService', () => {
  it('fans out payment_confirmed to every active SSE subscriber for the same order', async () => {
    const service = new PaymentEventService();
    const pending = () => Promise.resolve('pending');

    const first = collectUntilComplete(service, 'order-1', pending);
    const second = collectUntilComplete(service, 'order-1', pending);

    await new Promise((resolve) => setImmediate(resolve));
    await service.publishOrderCompleted('order-1', 'user-1');

    const [firstMessages, secondMessages] = await Promise.all([first, second]);
    const firstPayload = JSON.parse(firstMessages.find((m) => m.data)?.data ?? '{}');
    const secondPayload = JSON.parse(secondMessages.find((m) => m.data)?.data ?? '{}');

    assert.equal(firstPayload.event, 'payment_confirmed');
    assert.equal(secondPayload.event, 'payment_confirmed');
  });

  it('maps completed DB recheck to payment_confirmed', async () => {
    const service = new PaymentEventService();
    const messages = await collectUntilComplete(service, 'order-2', () =>
      Promise.resolve('completed'),
    );
    const payload = JSON.parse(messages.find((m) => m.data)?.data ?? '{}');
    assert.equal(payload.event, 'payment_confirmed');
  });

  it('removes only the disconnected listener and keeps sibling streams alive', async () => {
    const service = new PaymentEventService();
    const pending = () => Promise.resolve('pending');

    const survivorPromise = collectUntilComplete(service, 'order-3', pending);
    const doomed = service.subscribe('order-3', pending).subscribe();

    await new Promise((resolve) => setImmediate(resolve));
    doomed.unsubscribe();

    await service.publishOrderCompleted('order-3', 'user-3');
    const survivorMessages = await survivorPromise;
    const payload = JSON.parse(survivorMessages.find((m) => m.data)?.data ?? '{}');
    assert.equal(payload.event, 'payment_confirmed');
  });
});

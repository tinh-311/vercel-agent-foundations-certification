/**
 * Durable return workflow. Each side effect is its own step, so when a later
 * step fails and the workflow retries/replays, steps that already completed
 * (customer notification, refund pre-authorization) are NOT run again; their
 * recorded results are reused.
 */
import { createWebhook, FatalError, sleep } from "workflow";
import {
  ApiRequestError,
  createReturn,
  getOrder,
  getReturn,
  isPermanentApiError,
  notifyReturnInProcess,
  preauthorizeRefund,
} from "@/lib/api";

interface ReturnItem {
  productId: string;
  quantity: number;
}

export interface ReturnFlowInput {
  orderId: string;
  reason: string;
  items: ReturnItem[];
}

type Outcome = {
  decision: string | null;
  refundAmount: number | null;
  notes: string | null;
};

/** Permanent (4xx) errors stop retrying; transient ones are retried by the workflow. */
async function fatalOnPermanent<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (isPermanentApiError(err)) throw new FatalError(err.message);
    throw err;
  }
}

/**
 * Pre-flight check used by the chat tool, before the return workflow starts:
 * is the order real and fulfilled? Returns `{ ok: false }` for the model to
 * explain; transient failures are thrown so the step retries.
 */
export async function checkReturnEligibilityStep(input: { orderId: string }) {
  "use step";
  try {
    const order = await getOrder(input.orderId);
    if (order.status === "paid" || order.status === "cancelled") {
      return {
        ok: false as const,
        error: `Order ${order.id} is ${order.status}, so it can't be returned. Only fulfilled (shipped or delivered) orders can be.`,
      };
    }
    return {
      ok: true as const,
      order: {
        id: order.id,
        status: order.status,
        items: order.items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
        })),
      },
    };
  } catch (err) {
    if (isPermanentApiError(err)) {
      return {
        ok: false as const,
        error:
          err.status === 404
            ? `No order with id ${input.orderId} was found.`
            : `The store service rejected the request: ${err.message}`,
      };
    }
    throw err;
  }
}

async function notifyCustomerStep(orderId: string) {
  "use step";
  await notifyReturnInProcess(orderId);
}

async function preauthorizeRefundStep(orderId: string) {
  "use step";
  return fatalOnPermanent(async () => {
    const refund = await preauthorizeRefund(orderId);
    return { id: refund.id, amount: refund.amount, currency: refund.currency };
  });
}

async function fileReturnStep(input: ReturnFlowInput & { callback: string }) {
  "use step";
  return fatalOnPermanent(async () => {
    const ret = await createReturn(input);
    return { id: ret.id, status: ret.status };
  });
}

async function pollReturnStep(returnId: string): Promise<Outcome> {
  "use step";
  return fatalOnPermanent(async () => {
    const ret = await getReturn(returnId);
    return {
      decision: ret.decision,
      refundAmount: ret.refundAmount,
      notes: ret.notes,
    };
  });
}

export async function returnFlow(input: ReturnFlowInput) {
  "use workflow";

  await notifyCustomerStep(input.orderId);
  const refund = await preauthorizeRefundStep(input.orderId);

  // The store API POSTs the final decision to this URL 15-60s after filing.
  const webhook = createWebhook();
  const filed = await fileReturnStep({ ...input, callback: webhook.url });

  // Prefer the webhook callback; if it never arrives (e.g. the API cannot
  // reach this deployment) fall back to polling the return's status.
  const outcome: Outcome | null = await Promise.race([
    webhook.then(async (request) => {
      const body = (await request.json()) as Partial<Outcome>;
      return {
        decision: body.decision ?? null,
        refundAmount: body.refundAmount ?? null,
        notes: body.notes ?? null,
      };
    }),
    sleep("90s").then(() => null),
  ]);
  const decision = outcome ?? (await pollReturnStep(filed.id));

  return {
    returnId: filed.id,
    orderId: input.orderId,
    preauthorizedRefund: refund,
    ...decision,
  };
}

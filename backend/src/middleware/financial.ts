import type { NextFunction, Request, RequestHandler, Response } from "express";
import { Settings } from "../models/Finance";
import { transactional } from "./transaction";

let queue: Promise<unknown> = Promise.resolve();

// Refunds, payouts, cash confirmations and rate changes run one at a time.
// The queue covers this process. The shared counter makes transactions from other
// server processes conflict and retry (needs a replica set, such as Atlas).
export const financial = (handler: (req: any, res: any, next: NextFunction) => unknown): RequestHandler => {
  const run = transactional(async (req, res, next) => {
    await Settings.updateOne({ _id: "platform" }, { $inc: { lockVersion: 1 } }, { upsert: true });
    await handler(req, res, next);
  });
  return (req: Request, res: Response, next: NextFunction) => {
    const job = queue.then(() => run(req, res, next));
    queue = job.catch(() => undefined);
    return job.catch(next);
  };
};

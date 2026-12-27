import type { NextFunction, Request, RequestHandler, Response } from "express";
import mongoose from "mongoose";

mongoose.set("transactionAsyncLocalStorage", true);
let supported: boolean | undefined;
const ABORT = new Error("abort");

// Runs a handler inside one transaction: any error response rolls everything back,
// and server errors (including write conflicts) are retried. A standalone MongoDB
// has no transactions, so the handler then runs as it is.
export const transactional = (handler: (req: any, res: any, next: NextFunction) => unknown): RequestHandler =>
  async (req: Request, res: Response, next: NextFunction) => {
    if (supported === undefined) {
      const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
      supported = Boolean(hello.setName) || hello.msg === "isdbgrid";
    }
    if (!supported) return void (await handler(req, res, next));
    let code = 500;
    let body: unknown = { message: "Could not complete the request. Please try again." };
    for (let attempt = 0; attempt < 5; attempt++) {
      code = 200;
      const held = { status(c: number) { code = c; return held; }, json(b: unknown) { body = b; return held; } };
      try {
        await mongoose.connection.transaction(async () => {
          await handler(req, held, next);
          if (code >= 400) throw ABORT;
        });
        break;
      } catch (error) {
        if (error !== ABORT) code = 500;
        if (code < 500) break;
        await new Promise((r) => setTimeout(r, 30 * (attempt + 1)));
      }
    }
    res.status(code).json(body);
  };

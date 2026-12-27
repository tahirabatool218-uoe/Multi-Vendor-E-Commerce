import type { NextFunction, Request, Response } from "express";

// Default for the whole API: nothing is stored by browsers or proxies.
// Accounts, carts, orders, payments, refunds, finance and admin data stay here.
export const noStore = (_req: Request, res: Response, next: NextFunction): void => {
  res.set("Cache-Control", "no-store");
  next();
};

// Public catalog reads. Caches may keep a copy but must ask before every reuse
// ("no-cache"), so price, stock, edits and deletions are never served stale.
// Express adds an ETag and answers 304 with no body when nothing has changed.
// Requests that carry a token, and error responses, stay "no-store".
export const publicRevalidate = (req: Request, res: Response, next: NextFunction): void => {
  res.vary("Authorization");
  if (!req.headers.authorization) {
    const json = res.json.bind(res);
    res.json = (body: unknown) => {
      if (res.statusCode >= 200 && res.statusCode < 300) res.set("Cache-Control", "public, no-cache");
      return json(body);
    };
  }
  next();
};

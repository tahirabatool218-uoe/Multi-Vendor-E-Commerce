export const salePrice = (list: number, discount: number) => Math.round(list * (100 - discount)) / 100;

export const validDiscount = (value: unknown) =>
  value === undefined || (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 90);

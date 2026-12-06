/**
 * Pro plans sold in the App Store (subscription group "Rakkeb Pro") and the live-time cap each one buys.
 *
 * The cap is per billing period, not per calendar month, so a weekly plan cannot spend a month's allowance.
 * Live time costs about $1.0–1.3 an hour upstream (docs: cost per live hour), so each cap stays under what
 * the plan earns after Apple's commission.
 */

export interface Plan {
  readonly productId: string;
  /** Live-session seconds allowed per billing period. */
  readonly capSeconds: number;
}

export const WEEKLY_PRODUCT_ID = "com.joevenner.rakkeb.pro.weekly";
export const MONTHLY_PRODUCT_ID = "com.joevenner.rakkeb.pro.monthly";

const PLANS: ReadonlyMap<string, Plan> = new Map([
  // $3.99 a week: 1.5 h costs at most about $2, under the ~$2.80 left after Apple's 30 %.
  [WEEKLY_PRODUCT_ID, { productId: WEEKLY_PRODUCT_ID, capSeconds: 1.5 * 3600 }],
  // $9.99 a month: 5 h costs at most about $6.50, under the ~$7 left after Apple's 30 %.
  [MONTHLY_PRODUCT_ID, { productId: MONTHLY_PRODUCT_ID, capSeconds: 5 * 3600 }],
]);

/** The plan for an App Store product id; null for anything we do not sell. */
export function planFor(productId: string): Plan | null {
  return PLANS.get(productId) ?? null;
}

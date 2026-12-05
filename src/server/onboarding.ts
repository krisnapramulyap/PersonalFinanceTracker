import "server-only";
import { withOwner, withUser } from "./db";
import type { SessionUser } from "./auth";

export interface OnboardingState {
  tour: "new" | "seen";
  hidden: boolean;
  steps: { accounts: boolean; transactions: boolean; budgets: boolean; reminders: boolean };
}

/** Status tur + langkah awal. Tur/daftar milik akun yang login; kemajuan langkah dihitung dari data yang diakses (untuk akun gabungan: data bersama). */
export async function onboardingState(user: SessionUser): Promise<OnboardingState> {
  const [p] = await withOwner((q) => q<{ tour_state: "new" | "seen"; checklist_hidden: boolean }>("select tour_state, checklist_hidden from profiles where id = $1", [user.id]));
  const [c] = await withUser(user.dataId, (q) => q<{ acc: number; funded: number; tx: number; bud: number; rem: number }>(
    `select (select count(*) from accounts)::int as acc, (select count(*) from accounts where initial_balance <> 0)::int as funded,
            (select count(*) from transactions)::int as tx, (select count(*) from budgets)::int as bud,
            ((select count(*) from bills) + (select count(*) from subscriptions))::int as rem`), user.id);
  return {
    tour: p?.tour_state ?? "seen", hidden: p?.checklist_hidden ?? false,
    steps: { accounts: c.acc > 1 || c.funded > 0 || c.tx > 0, transactions: c.tx > 0, budgets: c.bud > 0, reminders: c.rem > 0 },
  };
}

export async function updateOnboarding(user: SessionUser, patch: { tour?: "new" | "seen"; hidden?: boolean }): Promise<void> {
  await withOwner((q) => q(
    "update profiles set tour_state = coalesce($2, tour_state), checklist_hidden = coalesce($3, checklist_hidden) where id = $1",
    [user.id, patch.tour ?? null, patch.hidden ?? null]));
}

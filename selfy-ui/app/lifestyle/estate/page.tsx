"use client";

import LifestyleShopLayout from "@/app/components/LifestyleShopLayout";

const KIND_ENDPOINT: Record<string, string> = {
  investment:  "/lifestyle/{charId}/estate/invest",
  property:    "/lifestyle/{charId}/estate/buy-property",
  loan:        "/lifestyle/{charId}/estate/loan",
};

const KIND_LABEL: Record<string, string> = {
  investment:  "Invest",
  property:    "Buy Property",
  loan:        "Take Loan",
};

export default function EstatePage() {
  return (
    <LifestyleShopLayout
      section="estate"
      title="Estate"
      icon="home"
      color="#6366F1"
      tintBg="linear-gradient(135deg, #EEF2FF, #E0E7FF)"
      glow="rgba(99,102,241,0.16)"
      actionForItem={(kind, item) => ({
        endpoint: KIND_ENDPOINT[kind ?? "investment"] ?? "/lifestyle/{charId}/estate/invest",
        body: { item_id: item.id },
      })}
      actionLabel={(kind, item) =>
        item.available ? (KIND_LABEL[kind ?? "investment"] ?? "Confirm") : (item.lock_reason ?? "Locked")
      }
    />
  );
}

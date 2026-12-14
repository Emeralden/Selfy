"use client";

import LifestyleShopLayout from "@/app/components/LifestyleShopLayout";

export default function LeisurePage() {
  return (
    <LifestyleShopLayout
      section="leisure"
      title="Leisure"
      icon="sports_esports"
      color="#10B981"
      tintBg="linear-gradient(135deg, #ECFDF5, #D1FAE5)"
      glow="rgba(16,185,129,0.16)"
      actionForItem={(_, item) => ({
        endpoint: "/lifestyle/{charId}/leisure/book",
        body: { item_id: item.id },
      })}
      actionLabel={(_, item) => (item.available ? "Go for It" : item.lock_reason ?? "Locked")}
    />
  );
}

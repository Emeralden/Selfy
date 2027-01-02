"use client";

import LifestyleShopLayout from "@/app/components/LifestyleShopLayout";

export default function BazaarPage() {
  return (
    <LifestyleShopLayout
      section="bazaar"
      title="Bazaar"
      icon="storefront"
      color="#F59E0B"
      tintBg="linear-gradient(135deg, #FFFBEB, #FEF3C7)"
      glow="rgba(245,158,11,0.16)"
      backHref="/finances"
      actionForItem={(_, item, mode = "cash") => ({
        endpoint: "/lifestyle/{charId}/bazaar/buy",
        body: { item_id: item.id, payment: mode },
      })}
      actionLabel={(_, item) => (item.available ? "Buy Cash" : item.lock_reason ?? "Locked")}
    />
  );
}

"use client";

import { useParams } from "next/navigation";
import NpcProfileView from "@/app/components/NpcProfileView";

export default function NpcPage() {
  const { npcId } = useParams<{ npcId: string }>();
  return <NpcProfileView npcId={npcId} backHref="/social" headerIcon="diversity_1" />;
}

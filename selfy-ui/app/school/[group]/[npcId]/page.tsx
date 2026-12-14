"use client";

import { use } from "react";
import NpcProfileView from "@/app/components/NpcProfileView";

export default function SchoolNpcPage({
  params,
}: {
  params: Promise<{ group: string; npcId: string }>;
}) {
  const { group, npcId } = use(params);
  return <NpcProfileView npcId={npcId} backHref={`/school/${group}`} headerIcon="groups" />;
}

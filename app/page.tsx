import { KnowledgeApp } from "@/components/KnowledgeApp";
import { getInitialKnowledgePayload } from "@/lib/xueke/provider";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function HomePage() {
  // 首屏在服务端取得默认年级数据并交给客户端水合，避免页面挂载后重复请求。
  const initialPayload = await getInitialKnowledgePayload();
  return <KnowledgeApp initialPayload={initialPayload} />;
}

import { NextResponse } from "next/server";
import { apiError, PRIVATE_NO_STORE_HEADERS } from "@/lib/server/http";
import { parseKnowledgeQuery } from "@/lib/server/knowledge-query";
import { getKnowledgeTreeFailurePayload, getKnowledgeTreePayload } from "@/lib/xueke/provider";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = parseKnowledgeQuery(request);
  if (!query) return apiError("学科或年级参数无效", "INVALID_KNOWLEDGE_QUERY", 400);

  try {
    const payload = await getKnowledgeTreePayload(query.subjectId, query.grade);
    return NextResponse.json(payload, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (error) {
    const failure = getKnowledgeTreeFailurePayload(error);
    return NextResponse.json({ ...failure.payload, error: failure.payload.notice, code: failure.code }, {
      status: failure.httpStatus,
      headers: PRIVATE_NO_STORE_HEADERS,
    });
  }
}

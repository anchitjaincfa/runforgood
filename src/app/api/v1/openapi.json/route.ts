import { NextResponse } from "next/server";
import { buildOpenApi } from "@/lib/actions/openapi";
import { CACHE_PUBLIC, corsHeaders, optionsResponse } from "@/lib/actions/http";

export function GET() {
  return NextResponse.json(buildOpenApi(), { headers: { ...corsHeaders(), "Cache-Control": CACHE_PUBLIC } });
}
export function OPTIONS() {
  return optionsResponse(true);
}

import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const engineUrl = process.env.NEXT_PUBLIC_ENGINE_URL;
    
    if (!engineUrl) throw new Error("Engine URL not configured in .env.local");

    const url = new URL(engineUrl + "/render-video");

    const res = await fetch(url.toString(), {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "X-Falconix-Token": "VIVEZ_SECRET_123",
      },
      body: JSON.stringify(body),
    });
    
    const data = await res.json();
    if (res.ok == false) throw new Error(data.error || "Engine failed");
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { endpoint, data } = body;

    // This tells the cloud (Codespace/Netlify) to talk to the PC (localhost:8765)
    const res = await fetch(`http://127.0.0.1:8765${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    const result = await res.json();
    return NextResponse.json(result, { status: res.status });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Engine offline" }, { status: 500 });
  }
}

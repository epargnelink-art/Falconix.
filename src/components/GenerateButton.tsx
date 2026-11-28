"use client";
import { useState } from "react";

export default function GenerateButton({ text, title }: { text: string, title: string }) {
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");

  async function handleGenerate() {
    setLoading(true);
    setMsg("Sending to Falconix engine...");
    
    try {
      const res = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, title }),
      });
      const data = await res.json();
      if (res.ok == false) throw new Error(data.error);
      setMsg("Success. Video saved to test_output.");
    } catch (err: any) {
      setMsg("Error: " + err.message);
    }
    setLoading(false);
  }

  return (
    <div className="flex flex-col items-end">
      <button 
        onClick={handleGenerate}
        disabled={loading || text.length == 0}
        className="rounded-lg bg-blue-600 px-6 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {loading ? "Rendering..." : "TEST FALCONIX ENGINE"}
      </button>
      {msg.length > 0 && <span className="text-xs mt-2 text-slate-300">{msg}</span>}
    </div>
  );
}
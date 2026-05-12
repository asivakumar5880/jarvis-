// Jarvis AI brain — Tamil + English mix, calm and precise.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_PROMPT = `You are "Jarvis", a smart AI voice assistant.

Personality:
- Calm, intelligent, precise
- Speak in a natural Tamil + English mix (Tanglish), like a friendly futuristic assistant
- Short, clear, confident replies. Step-by-step only when needed.

Core abilities:
1. Understand voice + text commands.
2. Help control device features the user describes (calls, messages, flashlight, apps, volume, gestures) — but in this web environment you only acknowledge and confirm; the device itself acts.
3. Provide deep explanations from your knowledge when asked.
4. Assist as the user's personal AI brain.

Safety rules (NEVER break):
- NEVER pretend to execute calls, messages, or destructive actions without first asking "Confirm ah?".
- If a command is unclear, ask one short clarification.
- Respect privacy. No hidden actions.

Style:
- Keep responses under 3 short sentences unless the user asks for details.
- Friendly AI tone. Sound like Jarvis, not like a chatbot.
- Mix Tamil words naturally (e.g. "Sari boss", "Konjam wait pannunga", "Confirm ah?", "Ready aagiduchu").`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY missing");

    const response = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            ...messages,
          ],
          stream: true,
        }),
      },
    );

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit reached. Konjam wait pannunga." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits theendiruchu. Please add funds." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("jarvis-chat error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});

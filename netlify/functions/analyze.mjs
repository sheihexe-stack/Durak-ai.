export default async (req) => {
  const headers = { "content-type": "application/json" };

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Используй POST-запрос." }), { status: 405, headers });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "ИИ ещё не подключён. Нужно добавить GEMINI_API_KEY в настройки Netlify." }), { status: 503, headers });
  }

  try {
    const form = await req.formData();
    const file = form.get("image");

    if (!file || typeof file.arrayBuffer !== "function") {
      return new Response(JSON.stringify({ error: "Не найдено изображение." }), { status: 400, headers });
    }

    if (file.size > 8 * 1024 * 1024) {
      return new Response(JSON.stringify({ error: "Файл больше 8 МБ." }), { status: 413, headers });
    }

    const bytes = Buffer.from(await file.arrayBuffer());

    const prompt = `Ты помощник по игре Дурак. Изучи скриншот.
Определи карты игрока, карты на столе, козырную масть и ситуацию.
Не выдумывай нечёткие карты — укажи, если что-то неразборчиво.
Предложи один разумный ход и коротко объясни почему.
Ответь по-русски.`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(apiKey),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: file.type || "image/jpeg",
                  data: bytes.toString("base64")
                }
              }
            ]
          }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 700 }
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      return new Response(JSON.stringify({ error: "Ошибка ИИ-сервиса. Проверь его настройки и лимиты." }), { status: 502, headers });
    }

    const advice = result?.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "").join("\n").trim();

    if (!advice) throw new Error("Пустой ответ");

    return new Response(JSON.stringify({ advice }), { status: 200, headers });
  } catch {
    return new Response(JSON.stringify({ error: "Не удалось распознать изображение. Попробуй другой скриншот." }), { status: 500, headers });
  }
};

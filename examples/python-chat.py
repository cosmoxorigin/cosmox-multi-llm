"""Chat with the Cosmox Multi-LLM gateway using the OpenAI SDK.

The gateway must be running (npm run dev) and COSMOX_API_KEY must be set
to the unified API key from the dashboard Keys page (it starts with
"cosmox-"). Usage: COSMOX_API_KEY=cosmox-... python python-chat.py
"""

import os

from openai import OpenAI

client = OpenAI(
    base_url="http://localhost:3001/v1",
    api_key=os.environ["COSMOX_API_KEY"],
)

resp = client.chat.completions.create(
    model="auto",  # let the router pick; or specify e.g. "gemini-2.5-flash"
    messages=[{"role": "user", "content": "Summarise the fall of Rome in one sentence."}],
)
print(resp.choices[0].message.content)
print("Routed via:", resp.headers.get("x-routed-via"))

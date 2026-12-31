export interface ExtractedDish {
  name: string;
  description?: string;
  price_minor?: number;
  dietary?: 'veg' | 'nonveg';
}

export interface ScanExtraction {
  items: ExtractedDish[];
  confidence: number | null;
  provider: string;
}

export interface ScanProvider {
  name: string;
  extract(input: { images: { dataUrl: string }[]; note?: string | null }): Promise<ScanExtraction>;
}

/** Default provider: no vendor configured, so nothing is invented — the job
 *  lands in the owner's review queue for manual entry. */
export const manualProvider: ScanProvider = {
  name: 'manual',
  async extract() {
    return { items: [], confidence: null, provider: 'manual' };
  },
};

const OPENAI_PROMPT =
  'Extract every dish from this menu photo. Reply with JSON only: ' +
  '{"items":[{"name":string,"description":string,"price_minor":integer,"dietary":"veg"|"nonveg"}]}. ' +
  'price_minor is the price in paise (rupees * 100). Omit dishes you cannot read.';

function sanitizeItems(raw: unknown): ExtractedDish[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: ExtractedDish[] = [];
  for (const entry of list) {
    const item = entry as Record<string, unknown>;
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    if (!name) continue;
    const price = Number(item.price_minor);
    out.push({
      name: name.slice(0, 120),
      description: typeof item.description === 'string' ? item.description.slice(0, 300) : '',
      price_minor: Number.isFinite(price) && price >= 0 ? Math.round(price) : 0,
      dietary: item.dietary === 'nonveg' ? 'nonveg' : 'veg',
    });
  }
  return out;
}

/** OpenAI-compatible vision provider. Only active when SCAN_PROVIDER=openai
 *  and OPENAI_API_KEY are set; the vendor decision stays with the product owner. */
export function createOpenAiProvider(apiKey: string, model = 'gpt-4o-mini'): ScanProvider {
  return {
    name: 'openai',
    async extract({ images, note }) {
      const content: Record<string, unknown>[] = [{ type: 'text', text: OPENAI_PROMPT }];
      if (note) content.push({ type: 'text', text: `Context from the owner: ${note}` });
      images.forEach((image) => content.push({ type: 'image_url', image_url: { url: image.dataUrl } }));

      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'You extract menu items from photos and return JSON.' },
            { role: 'user', content },
          ],
        }),
      });
      if (!res.ok) throw new Error(`scan provider failed: ${res.status}`);

      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = json.choices?.[0]?.message?.content ?? '{}';
      let parsed: { items?: unknown } = {};
      try {
        parsed = JSON.parse(text) as { items?: unknown };
      } catch {
        parsed = {};
      }
      const items = sanitizeItems(parsed.items);
      return { items, confidence: items.length ? 0.7 : null, provider: 'openai' };
    },
  };
}

export function getProvider(): ScanProvider {
  if (process.env.SCAN_PROVIDER === 'openai' && process.env.OPENAI_API_KEY) {
    return createOpenAiProvider(process.env.OPENAI_API_KEY, process.env.SCAN_MODEL ?? 'gpt-4o-mini');
  }
  return manualProvider;
}

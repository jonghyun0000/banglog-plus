import type {
  UsPriceInput,
  UsPriceItem,
  UsPriceResult,
} from "../../shared/us-prices.js";
import {
  matchesMarket,
  priceSources,
  type PriceSource,
} from "./us-prices-catalog.js";

const cacheMs = 5 * 60_000;
const unavailableMs = 15_000;
const byteLimit = 2 * 1024 * 1024;

function readableText(html: string) {
  const entities: Record<string, string> = {
    nbsp: " ",
    amp: "&",
    quot: '"',
    apos: "'",
    mdash: "—",
    ndash: "–",
    rsquo: "’",
  };
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(
      /<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
      " ",
    )
    .replace(/<[^<>]+>/g, " ")
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (raw: string, entity: string) => {
      if (!entity.startsWith("#")) return entities[entity.toLowerCase()] ?? raw;
      const cp = entity.startsWith("#x")
        ? parseInt(entity.slice(2), 16)
        : Number(entity.slice(1));
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : raw;
    })
    .replace(/\s+/g, " ")
    .trim();
}

type PagePrices = {
  title: string;
  checkedAt: string;
  prices: Map<
    UsPriceInput["scope"],
    { priceUsd: number; priceHighUsd?: number }
  >;
};
function extractPrices(
  source: PriceSource,
  html: string,
  checkedAt: string,
): PagePrices | null {
  const title = readableText(
    html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1] ?? "",
  );
  if (!title || title.length > 160) return null;
  const text = readableText(html);
  if (!source.required.every((marker) => text.includes(marker))) return null;
  const prices: PagePrices["prices"] = new Map();
  for (const offer of source.offers) {
    const match = offer.pattern.exec(text);
    if (!match) continue;
    const priceUsd = Number(match[1].replaceAll(",", ""));
    const priceHighUsd =
      match[2] === undefined ? undefined : Number(match[2].replaceAll(",", ""));
    if (
      !(priceUsd > 0) ||
      (priceHighUsd !== undefined && !(priceHighUsd >= priceUsd))
    )
      continue;
    prices.set(offer.scope, {
      priceUsd,
      ...(priceHighUsd === undefined ? {} : { priceHighUsd }),
    });
  }
  return prices.size ? { title, checkedAt, prices } : null;
}

async function readPublicPage(url: string, fetchPage: typeof fetch) {
  // Only URLs in the catalog reach this function. Never forward user input, images or request headers.
  const response = await fetchPage(url, {
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout(8_000),
    headers: {
      accept: "text/html",
      "user-agent": "Banglog/1.0 (public repair price lookup)",
    },
  });
  if (
    response.status !== 200 ||
    response.redirected ||
    (response.url && response.url !== url) ||
    !/^text\/html(?:;|$)/i.test(response.headers.get("content-type") ?? "") ||
    Number(response.headers.get("content-length")) > byteLimit ||
    !response.body
  ) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) return text + decoder.decode();
      bytes += part.value.byteLength;
      if (bytes > byteLimit) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(part.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export function createUsPriceLookup(
  fetchPage: typeof fetch = fetch,
  now = Date.now,
) {
  // These maps contain at most one entry per fixed catalog URL, never a submitted city or guest key.
  const cached = new Map<
    string,
    { page: PagePrices | null; expires: number }
  >();
  const pending = new Map<string, Promise<PagePrices | null>>();
  function pageFor(source: PriceSource) {
    const hit = cached.get(source.url);
    if (hit && hit.expires > now()) return Promise.resolve(hit.page);
    const reading = pending.get(source.url);
    if (reading) return reading;
    const work = readPublicPage(source.url, fetchPage)
      .then((html) =>
        html
          ? extractPrices(source, html, new Date(now()).toISOString())
          : null,
      )
      .catch(() => null)
      .then((page) => {
        cached.set(source.url, {
          page,
          expires: now() + (page ? cacheMs : unavailableMs),
        });
        return page;
      })
      .finally(() => pending.delete(source.url));
    pending.set(source.url, work);
    return work;
  }
  return async (input: UsPriceInput): Promise<UsPriceResult> => {
    const applicable = priceSources.flatMap((source) => {
      if (
        source.market &&
        !matchesMarket(source.market, input.state, input.city)
      )
        return [];
      const offer = source.offers.find((entry) => entry.scope === input.scope);
      return offer ? [{ source, offer }] : [];
    });
    if (!applicable.length) return { status: "no-coverage", items: [] };
    const candidates = await Promise.all(
      applicable.map(async ({ source, offer }): Promise<UsPriceItem | null> => {
        const page = await pageFor(source);
        const price = page?.prices.get(input.scope);
        if (!page || !price) return null;
        const en = input.language === "en";
        return {
          provider: source.provider,
          title: page.title,
          url: source.url,
          ...price,
          kind: source.market ? "service" : "product",
          locality: source.market ? "city" : "us-online",
          area: source.market
            ? source.market.name + ", " + source.market.state
            : en
              ? "U.S. online catalog"
              : "미국 온라인 판매가",
          description: offer.description[en ? 0 : 1],
          basis: offer.basis,
          unit: offer.unit,
          quantity: offer.quantity ?? 1,
          checkedAt: page.checkedAt,
        };
      }),
    );
    const items = candidates.filter(
      (item): item is UsPriceItem => item !== null,
    );
    return { status: items.length ? "found" : "unavailable", items };
  };
}

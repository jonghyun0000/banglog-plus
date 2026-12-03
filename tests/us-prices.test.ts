import { describe, expect, it, vi } from "vitest";
import { createUsPriceLookup } from "../server/sources/us-prices";
import { createApp } from "../server/routes/app";
import { loadConfig } from "../server/config";
import {
  usPriceInputSchema,
  usPriceResultSchema,
  type UsPriceInput,
} from "../shared/us-prices";

const sink: UsPriceInput = {
  country: "US",
  state: "CA",
  city: "San Jose",
  scope: "single-sink",
  language: "en",
};
const otp = "https://www.otp-inc.com/pricing";
const page = (body: string, status = 200) =>
  new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
const pricing = (amount: string) =>
  "<title>One Time Plumbing</title> San Jose, CA standard-access residential work in the San Jose area " +
  "<table><tr><td>Standard Drain Cleaning &mdash; Secondary lines (sinks, tubs, showers). Up to 50 ft.</td><td>" +
  amount +
  "</td></tr><tr><td>Sewer Camera Inspection</td><td>$999</td></tr></table>";

describe("US live publisher price lookup", () => {
  it("restricts a service to the selected state, city and work; never fetches unrecognized locations", async () => {
    const fetchPage = vi.fn<typeof fetch>();
    const lookup = createUsPriceLookup(fetchPage);
    for (const input of [
      { ...sink, state: "TX" },
      { ...sink, city: "San Jose Heights" },
      { ...sink, city: undefined },
      { ...sink, city: "Austin", scope: "mold-inspection" as const },
      { ...sink, city: "https://example.net/" },
    ])
      expect(await lookup(input)).toEqual({ status: "no-coverage", items: [] });
    expect(fetchPage).not.toHaveBeenCalled();
  });

  it("extracts the amount next to the correct service, even after a price change, and discloses its actual check time", async () => {
    let now = Date.UTC(2026, 11, 1, 12);
    let amount = "$420";
    const fetchPage = vi.fn<typeof fetch>(async (url, init) => {
      expect(init?.redirect).toBe("error");
      expect(init?.credentials).toBe("omit");
      expect(init?.body).toBeUndefined();
      expect(Object.keys(init?.headers ?? {}).sort()).toEqual([
        "accept",
        "user-agent",
      ]);
      return String(url) === otp
        ? page(pricing(amount))
        : page("not available", 503);
    });
    const lookup = createUsPriceLookup(fetchPage, () => now);
    const [en, ko] = await Promise.all([
      lookup(sink),
      lookup({ ...sink, city: "산호세", language: "ko" }),
    ]);
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(new Set(fetchPage.mock.calls.map(([url]) => String(url)))).toEqual(
      new Set([
        otp,
        "https://rokodraincleaning.com/drain-cleaning-san-jose-ca/",
      ]),
    );
    const checkedAt = new Date(now).toISOString();
    expect(usPriceResultSchema.parse(en).items).toMatchObject([
      {
        url: otp,
        priceUsd: 420,
        area: "San Jose, CA",
        basis: "flat",
        unit: "job",
        checkedAt,
      },
    ]);
    expect(ko.items[0].description).toContain("주택");
    amount = "$488.50";
    now += 60_000;
    expect(
      (await lookup({ ...sink, city: "San José" })).items[0],
    ).toMatchObject({ priceUsd: 420, checkedAt });
    now += 5 * 60_000;
    expect((await lookup(sink)).items[0]).toMatchObject({
      priceUsd: 488.5,
      checkedAt: new Date(now).toISOString(),
    });
    await expect(
      lookup({ ...sink, scope: "multi-backup" }),
    ).resolves.toMatchObject({ status: "unavailable", items: [] });
  });

  it("keeps a local published range separate from a fixed quote and rejects reversed ranges", async () => {
    const roko = (low: string, high: string) =>
      "<title>Roko Drain Cleaning</title> Austin, TX TYPICAL PRICE IN AUSTIN " +
      "Drain snaking / rooter service " +
      low +
      " &#8211; " +
      high +
      " Main sewer line clearing $490 – $650 Hydro jetting, drain line";
    const input = { ...sink, state: "TX", city: "Austin" };
    const lookup = createUsPriceLookup(async () => page(roko("$155", "$325")));
    expect(usPriceResultSchema.parse(await lookup(input)).items).toMatchObject([
      {
        area: "Austin, TX",
        priceUsd: 155,
        priceHighUsd: 325,
        unit: "job",
        basis: "typical-range",
      },
    ]);
    expect(
      (await lookup({ ...input, scope: "multi-backup" })).items[0],
    ).toMatchObject({ priceUsd: 490, priceHighUsd: 650 });
    const reversed = createUsPriceLookup(async () =>
      page(roko("$350", "$200")),
    );
    expect(await reversed(input)).toEqual({ status: "unavailable", items: [] });
  });

  it("expires a previous price after a failed refresh and can recover on a later request", async () => {
    let now = Date.UTC(2026, 11, 1);
    let body = pricing("$350");
    const lookup = createUsPriceLookup(
      async (url) => (String(url) === otp ? page(body) : page("offline", 503)),
      () => now,
    );
    expect((await lookup(sink)).items[0].priceUsd).toBe(350);
    now += 5 * 60_000;
    body = "<title>Pricing moved</title>";
    expect(await lookup(sink)).toEqual({ status: "unavailable", items: [] });
    body = pricing("$385");
    now += 15_000;
    expect((await lookup(sink)).items[0].priceUsd).toBe(385);
  });

  it("reads the NYC diagnostic fee even when the New Jersey fee appears first", async () => {
    const lookup = createUsPriceLookup(async (url) =>
      String(url).includes("astraelectric.com")
        ? page(
            "<title>Astra Electric</title> Manhattan, Brooklyn and Queens. All electrical service calls are subject to sales tax. Electrical service call rate: Bergen County, NJ $180 diagnostic electrical service call fee. Includes the first hour of work. Electrical service call rate: New York City $320 diagnostic electrical service call fee. Includes the first hour of work.",
          )
        : page("unavailable", 503),
    );
    const result = await lookup({
      ...sink,
      state: "NY",
      city: "NYC",
      scope: "fixture-check",
    });
    expect(result.items).toMatchObject([
      {
        provider: "Astra Electric",
        priceUsd: 320,
        unit: "visit",
        area: "New York, NY",
      },
    ]);
  });

  it.each([
    ["changed flat rate to an estimate", () => page(pricing("from $420"))],
    ["changed job to an hourly charge", () => page(pricing("$420 / hour"))],
    [
      "missing local evidence",
      () => page(pricing("$420").replace("San Jose, CA", "Austin, TX")),
    ],
    [
      "prices only in scripts",
      () =>
        page(
          "<title>One Time Plumbing</title><script>" +
            pricing("$420") +
            "</script>",
        ),
    ],
    ["redirect", () => Response.redirect("https://example.org/new-price", 302)],
    [
      "oversize body",
      () => page(pricing("$420") + " ".repeat(2 * 1024 * 1024)),
    ],
    [
      "bad content type",
      () =>
        new Response(pricing("$420"), {
          headers: { "content-type": "application/json" },
        }),
    ],
  ])(
    "fails closed for %s and returns no stale rate",
    async (_name, response) => {
      const lookup = createUsPriceLookup(async () => response());
      expect(await lookup(sink)).toEqual({ status: "unavailable", items: [] });
    },
  );

  it("uses U.S. product pack prices, including when the state has no local service source", async () => {
    const fetchPage = vi.fn<typeof fetch>(async (url) =>
      String(url).includes("1000bulbs.com")
        ? page(
            "<title>1000Bulbs.com</title> SKU: IRT-10231 Medium (E26) base 800 Lumens Pack of 4 - Euri Lighting EA19-6050e-4 $12.00 4 Pack $3.00 ea.",
          )
        : page(
            "<title>IKEA</title> SOLHETTA LED bulb E26 800 lumen, dimmable/globe opal $ 6 . 00 /2 pack Price $ 6.00/2 pack 605.839.43 Package quantity 2 pack",
          ),
    );
    const input: UsPriceInput = {
      country: "US",
      state: "HI",
      scope: "replaceable-bulb",
      language: "en",
    };
    const result = usPriceResultSchema.parse(
      await createUsPriceLookup(fetchPage)(input),
    );
    expect(result.items).toMatchObject([
      {
        provider: "IKEA U.S.",
        priceUsd: 6,
        basis: "retail",
        quantity: 2,
        locality: "us-online",
        unit: "pack",
      },
      {
        provider: "1000Bulbs",
        priceUsd: 12,
        quantity: 4,
        locality: "us-online",
        unit: "pack",
      },
    ]);
  });

  it("rejects sensitive extras and unknown states on the app route, and rate-limits repeated valid requests", async () => {
    const { app } = createApp({ config: loadConfig({}) });
    const valid = { ...sink, state: "TX", city: "San Jose" };
    const post = (payload: object) =>
      app.inject({ method: "POST", url: "/api/us/prices", payload });
    try {
      for (const extra of [
        { url: "https://example.org" },
        { photo: "data:image/png;base64,1234" },
        { city: "44 Main St" },
        { state: "unknown" },
        { country: "KR" },
        { scope: "unsure" },
      ]) {
        expect(
          usPriceInputSchema.safeParse({ ...valid, ...extra }).success,
        ).toBe(false);
        expect((await post({ ...valid, ...extra })).statusCode).toBe(400);
      }
      const reply = await post(valid);
      expect(reply.statusCode).toBe(200);
      expect(reply.json()).toEqual({ status: "no-coverage", items: [] });
      for (let i = 1; i < 20; i++)
        expect((await post(valid)).statusCode).toBe(200);
      expect((await post(valid)).statusCode).toBe(429);
    } finally {
      await app.close();
    }
  });
});

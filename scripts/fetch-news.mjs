import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

const OUTPUT_PATH = path.resolve(process.cwd(), "news.json");
const MAX_ARTICLES = 20;
const FEED_TIMEOUT_MS = 10_000;
const OG_TIMEOUT_MS = 6_000;
const OG_CONCURRENCY = 5;
const MAX_OG_HTML_BYTES = 180 * 1024;
const USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 LabarkouhNews/1.0";

const CHAD_RE_AR = /(تشاد|نجامينا|أنجمينا|التشادي|التشادية|ديبي|موندو|أبيشي|بحيرة\s*تشاد)/;
const AFRICA_RE_AR =
  /(أفريقيا|إفريقيا|أفريقي|إفريقي|تشاد|السودان|النيجر|نيجيريا|الكاميرون|ليبيا|إثيوبيا|كينيا|المغرب|الجزائر|تونس|موريتانيا|السنغال|مالي|الساحل|الكونغو|جنوب\s*أفريقيا|الصومال|أوغندا)/;
const CHAD_RE_FR =
  /(tchad|n['’]?djam[ée]na|tchadien|d[ée]by|moundou|ab[ée]ch[ée]|sarh|tibesti|borkou|ouadda[ïi])/i;
const CHAD_RE_EN =
  /\b(chad|chadian|n['’]?djamena|ndjamena|deby|moundou|abeche|sarh|tibesti)\b/i;

const FEEDS = {
  ar: {
    chad: [
      { url: "https://www.france24.com/ar/%D8%A3%D9%81%D8%B1%D9%8A%D9%82%D9%8A%D8%A7/rss", source: "France 24", lang: "ar", keywordFilter: CHAD_RE_AR },
      { url: "https://feeds.bbci.co.uk/arabic/rss.xml", source: "BBC Arabic", lang: "ar", keywordFilter: CHAD_RE_AR },
      { url: "https://news.google.com/rss/search?q=%D8%AA%D8%B4%D8%A7%D8%AF+OR+%D9%86%D8%AC%D8%A7%D9%85%D9%8A%D9%86%D8%A7+OR+%D8%A3%D9%86%D8%AC%D9%85%D9%8A%D9%86%D8%A7&hl=ar&gl=SA&ceid=SA:ar", source: "Google News", lang: "ar", isGoogle: true },
      { url: "https://news.google.com/rss/search?q=%22%D8%A8%D8%AD%D9%8A%D8%B1%D8%A9+%D8%AA%D8%B4%D8%A7%D8%AF%22+OR+%D8%A7%D9%84%D8%AA%D8%B4%D8%A7%D8%AF%D9%8A+OR+%D8%A7%D9%84%D8%AA%D8%B4%D8%A7%D8%AF%D9%8A%D8%A9+OR+%22%D8%AF%D9%8A%D8%A8%D9%8A%22+%D8%AA%D8%B4%D8%A7%D8%AF&hl=ar&gl=EG&ceid=EG:ar", source: "Google News", lang: "ar", isGoogle: true }
    ],
    africa: [
      { url: "https://www.france24.com/ar/%D8%A3%D9%81%D8%B1%D9%8A%D9%82%D9%8A%D8%A7/rss", source: "France 24", lang: "ar" },
      { url: "https://feeds.bbci.co.uk/arabic/rss.xml", source: "BBC Arabic", lang: "ar", keywordFilter: AFRICA_RE_AR },
      { url: "https://news.google.com/rss/search?q=%D8%A3%D9%81%D8%B1%D9%8A%D9%82%D9%8A%D8%A7+OR+%22%D8%A7%D9%84%D8%A7%D8%AA%D8%AD%D8%A7%D8%AF+%D8%A7%D9%84%D8%A3%D9%81%D8%B1%D9%8A%D9%82%D9%8A%22+OR+%D8%A7%D9%84%D8%B3%D8%A7%D8%AD%D9%84&hl=ar&gl=SA&ceid=SA:ar", source: "Google News", lang: "ar", isGoogle: true }
    ],
    world: [
      { url: "https://feeds.bbci.co.uk/arabic/rss.xml", source: "BBC Arabic", lang: "ar" },
      { url: "https://www.france24.com/ar/rss", source: "France 24", lang: "ar" },
      { url: "https://news.google.com/rss/headlines/section/topic/WORLD?hl=ar&gl=SA&ceid=SA:ar", source: "Google News", lang: "ar", isGoogle: true }
    ],
    sports: [
      { url: "https://www.france24.com/ar/%D8%B1%D9%8A%D8%A7%D8%B6%D8%A9/rss", source: "France 24 Sport", lang: "ar" },
      { url: "https://news.google.com/rss/headlines/section/topic/SPORTS?hl=ar&gl=SA&ceid=SA:ar", source: "Google News", lang: "ar", isGoogle: true },
      { url: "https://news.google.com/rss/search?q=%22%D9%83%D8%A3%D8%B3+%D8%A3%D9%85%D9%85+%D8%A3%D9%81%D8%B1%D9%8A%D9%82%D9%8A%D8%A7%22+OR+%22%D8%AF%D9%88%D8%B1%D9%8A+%D8%A3%D8%A8%D8%B7%D8%A7%D9%84+%D8%A3%D9%81%D8%B1%D9%8A%D9%82%D9%8A%D8%A7%22+OR+%D8%A7%D9%84%D9%85%D9%86%D8%AA%D8%AE%D8%A8+%D8%A7%D9%84%D8%AA%D8%B4%D8%A7%D8%AF%D9%8A&hl=ar&gl=SA&ceid=SA:ar", source: "Google News", lang: "ar", isGoogle: true }
    ]
  },
  fr: {
    chad: [
      { url: "https://www.rfi.fr/fr/afrique/rss", source: "RFI Afrique", lang: "fr", keywordFilter: CHAD_RE_FR },
      { url: "https://www.france24.com/fr/afrique/rss", source: "France 24", lang: "fr", keywordFilter: CHAD_RE_FR },
      { url: "https://news.google.com/rss/search?q=Tchad+OR+%22N'Djamena%22&hl=fr&gl=FR&ceid=FR:fr", source: "Google News", lang: "fr", isGoogle: true },
      { url: "https://news.google.com/rss/search?q=Tchad+(politique+OR+%C3%A9conomie+OR+sport+OR+s%C3%A9curit%C3%A9)&hl=fr&gl=FR&ceid=FR:fr", source: "Google News", lang: "fr", isGoogle: true }
    ],
    africa: [
      { url: "https://www.france24.com/fr/afrique/rss", source: "France 24", lang: "fr" },
      { url: "https://www.rfi.fr/fr/afrique/rss", source: "RFI Afrique", lang: "fr" },
      { url: "https://news.google.com/rss/search?q=%22Afrique+centrale%22+OR+Sahel+OR+%22Union+africaine%22&hl=fr&gl=FR&ceid=FR:fr", source: "Google News", lang: "fr", isGoogle: true }
    ],
    world: [
      { url: "https://www.france24.com/fr/monde/rss", source: "France 24", lang: "fr" },
      { url: "https://www.rfi.fr/fr/monde/rss", source: "RFI Monde", lang: "fr" },
      { url: "https://news.google.com/rss/headlines/section/topic/WORLD?hl=fr&gl=FR&ceid=FR:fr", source: "Google News", lang: "fr", isGoogle: true }
    ],
    sports: [
      { url: "https://www.france24.com/fr/sports/rss", source: "France 24 Sport", lang: "fr" },
      { url: "https://news.google.com/rss/headlines/section/topic/SPORTS?hl=fr&gl=FR&ceid=FR:fr", source: "Google News", lang: "fr", isGoogle: true },
      { url: "https://news.google.com/rss/search?q=Tchad+sport+OR+football+Afrique+OR+CAN&hl=fr&gl=FR&ceid=FR:fr", source: "Google News", lang: "fr", isGoogle: true }
    ]
  },
  en: {
    chad: [
      { url: "https://feeds.bbci.co.uk/news/world/africa/rss.xml", source: "BBC Africa", lang: "en", keywordFilter: CHAD_RE_EN },
      { url: "https://www.france24.com/en/africa/rss", source: "France 24", lang: "en", keywordFilter: CHAD_RE_EN },
      { url: "https://news.google.com/rss/search?q=Chad+OR+%22N'Djamena%22&hl=en-US&gl=US&ceid=US:en", source: "Google News", lang: "en", isGoogle: true },
      { url: "https://news.google.com/rss/search?q=Chad+(economy+OR+politics+OR+security+OR+sports)&hl=en-GB&gl=GB&ceid=GB:en", source: "Google News", lang: "en", isGoogle: true }
    ],
    africa: [
      { url: "https://feeds.bbci.co.uk/news/world/africa/rss.xml", source: "BBC Africa", lang: "en" },
      { url: "https://www.france24.com/en/africa/rss", source: "France 24", lang: "en" },
      { url: "https://news.google.com/rss/search?q=%22Central+Africa%22+OR+Sahel+OR+%22African+Union%22&hl=en-US&gl=US&ceid=US:en", source: "Google News", lang: "en", isGoogle: true }
    ],
    world: [
      { url: "https://feeds.bbci.co.uk/news/world/rss.xml", source: "BBC World", lang: "en" },
      { url: "https://www.france24.com/en/rss", source: "France 24", lang: "en" },
      { url: "https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en", source: "Google News", lang: "en", isGoogle: true }
    ],
    sports: [
      { url: "https://feeds.bbci.co.uk/sport/rss.xml", source: "BBC Sport", lang: "en" },
      { url: "https://www.france24.com/en/sport/rss", source: "France 24 Sport", lang: "en" },
      { url: "https://news.google.com/rss/search?q=AFCON+OR+%22African+football%22+OR+%22Chad+sport%22&hl=en-GB&gl=GB&ceid=GB:en", source: "Google News", lang: "en", isGoogle: true }
    ]
  }
};

const UNKNOWN_SOURCE = {
  ar: "مصدر إخباري",
  fr: "Source d'actualité",
  en: "News Source"
};

const GOOGLE_SOURCE_RE = /google\s*news|أخبار\s*google|actualit[ée]s\s*google|google\s*actualit[ée]s/i;
const ENTITY_MAP = {
  "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": "\"", "&#39;": "'",
  "&apos;": "'", "&nbsp;": " ", "&laquo;": "«", "&raquo;": "»",
  "&ndash;": "–", "&mdash;": "—", "&hellip;": "…",
  "&rsquo;": "’", "&lsquo;": "‘", "&rdquo;": "”", "&ldquo;": "“"
};

function unwrapCdata(str) {
  return String(str || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

function decodeEntities(str) {
  return String(str || "").replace(/&(?:#x([0-9a-f]+)|#([0-9]+)|[a-z]+);/gi, (match, hex, dec) => {
    if (hex) {
      const cp = parseInt(hex, 16);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : match;
    }
    if (dec) {
      const cp = parseInt(dec, 10);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : match;
    }
    return ENTITY_MAP[match.toLowerCase()] ?? match;
  });
}

function stripHtml(raw) {
  if (!raw) return "";
  const decoded = decodeEntities(unwrapCdata(raw));
  return decodeEntities(
    decoded
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  ).replace(/\s+/g, " ").trim();
}

function getTagContent(block, tagName) {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`<${escaped}(?:\\s[^>]*(?<!\\/))?>([\\s\\S]*?)<\\/${escaped}>`, "i");
  const m = block.match(re);
  return m ? m[1] : "";
}

function getTagAttr(tagStr, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i");
  const m = String(tagStr || "").match(re);
  return m ? (m[1] ?? m[2] ?? "") : "";
}

function extractTags(block, tagName) {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return block.match(new RegExp(`<${escaped}\\b[^>]*>`, "gi")) || [];
}

function safeUrl(raw, baseUrl) {
  if (!raw) return "";
  try {
    const parsed = baseUrl ? new URL(String(raw).trim(), baseUrl) : new URL(String(raw).trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
  } catch {
    return "";
  }
}

function safeImageUrl(raw, baseUrl) {
  let url = safeUrl(raw, baseUrl);
  if (!url) return "";
  if (url.startsWith("http://")) url = "https://" + url.slice(7);
  if (
    /(?:news\.google\.com|googleusercontent\.com\/J6_coF|google(?:usercontent)?\.com\/.*(?:branding|favicon|1x1)|pixel\.gif|spacer\.gif|blank\.gif|default[-_]?(?:share|image)|placeholder)/i.test(
      url
    )
  ) {
    return "";
  }
  return url;
}

function isGoogleHost(hostname) {
  return /(^|\.)(google\.com|google\.[a-z]{2,3}|googleusercontent\.com|gstatic\.com)$/i.test(
    String(hostname || "")
  );
}

function extractImgFromHtml(html, baseUrl) {
  if (!html) return "";
  const m = String(html).match(/<img[^>]+?(?:data-src|data-lazy-src|data-original|src)=["']([^"']+)["']/i);
  if (m && m[1]) return safeImageUrl(decodeEntities(m[1]), baseUrl);
  const s = String(html).match(/srcset=["']\s*([^"',\s]+)/i);
  if (s && s[1]) return safeImageUrl(decodeEntities(s[1]), baseUrl);
  return "";
}

function parseDate(raw) {
  const str = stripHtml(raw);
  if (!str) return 0;
  const t = Date.parse(str);
  return Number.isNaN(t) ? 0 : t;
}

function cleanGoogleTitle(rawTitle, rawSource) {
  let title = stripHtml(rawTitle);
  let source = stripHtml(rawSource);
  if (GOOGLE_SOURCE_RE.test(source)) source = "";

  const lastSep = Math.max(
    title.lastIndexOf(" - "),
    title.lastIndexOf(" — "),
    title.lastIndexOf(" – ")
  );
  if (lastSep >= 16) {
    const candidate = title.slice(lastSep + 3).trim();
    if (candidate.length >= 2 && candidate.length <= 55 && !GOOGLE_SOURCE_RE.test(candidate)) {
      if (!source) source = candidate;
      title = title.slice(0, lastSep).trim();
    }
  }
  title = title.replace(/\s+[-–—]\s*(google\s*news|أخبار\s*google|actualit[ée]s\s*google)$/i, "").trim();
  return { title, source };
}

function normalizeLinkForDedupe(link) {
  if (!link) return "";
  try {
    const u = new URL(link);
    ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "oc"].forEach((p) =>
      u.searchParams.delete(p)
    );
    return u.origin + u.pathname + u.search;
  } catch {
    return link.toLowerCase();
  }
}

function makeArticleId(link, title) {
  const seed = (link || title || "").toLowerCase().trim();
  let hash = 5381;
  for (let i = 0; i < seed.length; i += 1) {
    hash = ((hash << 5) + hash) + seed.charCodeAt(i);
  }
  return `art-${(hash >>> 0).toString(36)}`;
}

function getImageFromBlock(block, rawDesc, rawContent, isAtom) {
  for (const tag of [...extractTags(block, "media:content"), ...extractTags(block, "media:thumbnail")]) {
    const url = decodeEntities(getTagAttr(tag, "url"));
    const medium = getTagAttr(tag, "medium").toLowerCase();
    const type = getTagAttr(tag, "type").toLowerCase();
    const width = Number(getTagAttr(tag, "width") || 0);
    if (url && (!medium || medium === "image") && (!type || type.startsWith("image/")) && (!width || width >= 80)) {
      const ok = safeImageUrl(url);
      if (ok) return ok;
    }
  }

  for (const tag of extractTags(block, "itunes:image")) {
    const ok = safeImageUrl(decodeEntities(getTagAttr(tag, "href")));
    if (ok) return ok;
  }

  for (const tag of extractTags(block, "enclosure")) {
    const url = decodeEntities(getTagAttr(tag, "url"));
    const type = getTagAttr(tag, "type").toLowerCase();
    if (url && (!type || type.startsWith("image/") || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url))) {
      const ok = safeImageUrl(url);
      if (ok) return ok;
    }
  }

  if (isAtom) {
    for (const tag of extractTags(block, "link")) {
      if (getTagAttr(tag, "rel").toLowerCase() === "enclosure" && getTagAttr(tag, "type").toLowerCase().startsWith("image/")) {
        const ok = safeImageUrl(decodeEntities(getTagAttr(tag, "href")));
        if (ok) return ok;
      }
    }
  }

  return (
    extractImgFromHtml(decodeEntities(unwrapCdata(rawContent))) ||
    extractImgFromHtml(decodeEntities(unwrapCdata(rawDesc)))
  );
}

function parseXmlFeed(xmlText, feed, category) {
  const cleanXml = String(xmlText || "").replace(/^\uFEFF/, "").trim();
  if (!cleanXml || cleanXml[0] !== "<") throw new Error("Not XML");

  let blocks = cleanXml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const isAtom = blocks.length === 0;
  if (isAtom) blocks = cleanXml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
  if (blocks.length === 0) throw new Error("No entries");

  const items = [];
  for (const block of blocks) {
    const rawTitle = getTagContent(block, "title");
    let rawLink = stripHtml(getTagContent(block, "link"));
    if (!rawLink) {
      const linkTags = extractTags(block, "link");
      const preferred =
        linkTags.find((t) => getTagAttr(t, "rel").toLowerCase() === "alternate") ||
        linkTags.find((t) => !getTagAttr(t, "rel")) ||
        linkTags[0];
      if (preferred) rawLink = decodeEntities(getTagAttr(preferred, "href"));
    }

    const rawContent = getTagContent(block, "content:encoded") || getTagContent(block, "content");
    const rawDesc = isAtom ? (getTagContent(block, "summary") || rawContent) : getTagContent(block, "description");
    const rawDate = isAtom
      ? (getTagContent(block, "updated") || getTagContent(block, "published"))
      : (getTagContent(block, "pubDate") || getTagContent(block, "dc:date"));
    const rawSource = getTagContent(block, "source");

    const link = safeUrl(rawLink);
    const { title, source } = feed.isGoogle
      ? cleanGoogleTitle(rawTitle, rawSource)
      : { title: stripHtml(rawTitle), source: stripHtml(rawSource) || feed.source };

    if (!title) continue;

    let desc = stripHtml(rawDesc || rawContent);
    const descLow = desc.toLowerCase();
    const titleLow = title.toLowerCase();
    if (
      !desc ||
      desc.length < 20 ||
      descLow === titleLow ||
      (feed.isGoogle && (descLow.startsWith(titleLow.slice(0, 28)) || GOOGLE_SOURCE_RE.test(desc)))
    ) {
      desc = "";
    }

    if (feed.keywordFilter && !feed.keywordFilter.test(`${title} ${desc}`)) continue;

    items.push({
      id: makeArticleId(link, title),
      title,
      description: desc.slice(0, 320),
      link,
      image: getImageFromBlock(block, rawDesc, rawContent, isAtom),
      source: source || (feed.isGoogle ? UNKNOWN_SOURCE[feed.lang] : feed.source),
      lang: feed.lang,
      category,
      timestamp: parseDate(rawDate),
      isDemo: false
    });
  }

  return items;
}

function mixAndSortArticles(articles) {
  const seenTitles = new Set();
  const seenLinks = new Set();
  const unique = [];

  for (const art of articles) {
    const tKey = art.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 56);
    const lKey = normalizeLinkForDedupe(art.link);
    if ((tKey && seenTitles.has(tKey)) || (lKey && seenLinks.has(lKey))) continue;
    if (tKey) seenTitles.add(tKey);
    if (lKey) seenLinks.add(lKey);
    unique.push(art);
  }

  unique.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

  const bySourceCount = new Map();
  const selected = [];
  const deferred = [];

  for (const art of unique) {
    const sKey = (art.source || "").toLowerCase().trim();
    const c = bySourceCount.get(sKey) || 0;
    if (c < 2) {
      selected.push(art);
      bySourceCount.set(sKey, c + 1);
    } else {
      deferred.push(art);
    }
    if (selected.length >= MAX_ARTICLES) break;
  }

  if (selected.length < MAX_ARTICLES) {
    const extra = [];
    for (const art of deferred) {
      const sKey = (art.source || "").toLowerCase().trim();
      const c = bySourceCount.get(sKey) || 0;
      if (c < 4) {
        selected.push(art);
        bySourceCount.set(sKey, c + 1);
        if (selected.length >= MAX_ARTICLES) break;
      } else {
        extra.push(art);
      }
    }
    for (const art of extra) {
      if (selected.length >= MAX_ARTICLES) break;
      selected.push(art);
    }
  }

  return promoteFeaturedImage(selected.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)));
}

function promoteFeaturedImage(list) {
  const arr = [...list];
  const idx = arr.findIndex((a, i) => i < 10 && Boolean(a.image));
  if (idx > 0) {
    const [hero] = arr.splice(idx, 1);
    arr.unshift(hero);
  }
  return arr;
}

function findMetaContent(headHtml, keys) {
  const metaTags = headHtml.match(/<meta\b[^>]*>/gi) || [];
  const keySet = new Set(keys.map((k) => k.toLowerCase()));
  for (const tag of metaTags) {
    const prop = (getTagAttr(tag, "property") || getTagAttr(tag, "name") || "").toLowerCase().trim();
    if (keySet.has(prop)) {
      const content = decodeEntities(getTagAttr(tag, "content")).trim();
      if (content) return content;
    }
  }
  return "";
}

const ogCache = new Map();

async function fetchOgMeta(url) {
  if (!url) return null;
  if (ogCache.has(url)) return ogCache.get(url);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), OG_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: ctrl.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ar,fr;q=0.9,en;q=0.8"
      }
    });

    if (!res.ok) return null;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      return null;
    }

    const finalUrl = safeUrl(res.url || url);
    if (!finalUrl || isGoogleHost(new URL(finalUrl).hostname)) {
      ogCache.set(url, null);
      return null;
    }

    const charsetMatch = contentType.match(/charset=([^\s;]+)/i);
    const isUtf8 = !charsetMatch || /utf-?8/i.test(charsetMatch[1]);

    let html = "";
    if (res.body && typeof res.body.getReader === "function") {
      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let totalBytes = 0;
      while (totalBytes < MAX_OG_HTML_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        html += decoder.decode(value, { stream: true });
        if (/<\/head>/i.test(html)) break;
      }
      html += decoder.decode();
      await reader.cancel().catch(() => {});
    } else {
      html = (await res.text()).slice(0, MAX_OG_HTML_BYTES);
    }

    const headEnd = html.search(/<\/head>/i);
    const head = headEnd > -1 ? html.slice(0, headEnd) : html;

    const rawImg = findMetaContent(head, ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"]);
    const image = safeImageUrl(rawImg, finalUrl);

    let description = "";
    if (isUtf8) {
      const rawDesc = findMetaContent(head, ["og:description", "twitter:description", "description"]);
      if (rawDesc && !rawDesc.includes("\uFFFD")) description = stripHtml(rawDesc).slice(0, 320);
    }

    const result = { image, description, finalUrl };
    ogCache.set(url, result);
    return result;
  } catch {
    ogCache.set(url, null);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function mapWithConcurrency(items, limit, worker) {
  let idx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      await worker(items[current]);
    }
  });
  await Promise.all(runners);
}

async function fetchFeed(feed, category) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FEED_TIMEOUT_MS);
  try {
    const res = await fetch(feed.url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8"
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseXmlFeed(await res.text(), feed, category);
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const data = {};
  let totalArticles = 0;
  let totalWithImages = 0;

  for (const [lang, categories] of Object.entries(FEEDS)) {
    data[lang] = {};
    for (const [category, feeds] of Object.entries(categories)) {
      const settled = await Promise.allSettled(feeds.map((f) => fetchFeed(f, category)));
      const collected = [];
      for (const r of settled) {
        if (r.status === "fulfilled") collected.push(...r.value);
      }

      const selected = mixAndSortArticles(collected);
      const targets = selected.filter((a) => !a.image && a.link);

      await mapWithConcurrency(targets, OG_CONCURRENCY, async (article) => {
        const meta = await fetchOgMeta(article.link);
        if (!meta) return;
        if (meta.image) article.image = meta.image;
        if (!article.description && meta.description && meta.description.length >= 25) {
          article.description = meta.description;
        }
        if (meta.finalUrl && article.link.includes("news.google.com")) {
          article.link = meta.finalUrl;
        }
      });

      const finalList = promoteFeaturedImage(selected);
      data[lang][category] = finalList;
      totalArticles += finalList.length;
      totalWithImages += finalList.filter((a) => Boolean(a.image)).length;
      console.log(`[${lang}/${category}] ${finalList.length} articles (${finalList.filter((a) => a.image).length} with images)`);
    }
  }

  if (totalArticles === 0) {
    console.error("No articles fetched; keeping existing news.json untouched.");
    process.exit(1);
  }

  const contentHash = createHash("sha256")
    .update(
      JSON.stringify(
        Object.fromEntries(
          Object.entries(data).map(([lang, cats]) => [
            lang,
            Object.fromEntries(
              Object.entries(cats).map(([cat, list]) => [
                cat,
                list.map((a) => `${a.id}|${a.image}|${a.title}`)
              ])
            )
          ])
        )
      )
    )
    .digest("hex")
    .slice(0, 16);

  try {
    const existing = JSON.parse(await readFile(OUTPUT_PATH, "utf8"));
    if (existing && existing.contentHash === contentHash) {
      console.log(`No content change (hash=${contentHash}); skipping write.`);
      return;
    }
  } catch {
    // لا يوجد ملف news.json سابق
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    contentHash,
    stats: { totalArticles, totalWithImages },
    data
  };

  await writeFile(OUTPUT_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`Saved news.json (${totalArticles} articles, ${totalWithImages} with images, hash=${contentHash})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

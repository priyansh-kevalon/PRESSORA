import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  buildArticleLengthDirective,
  dedupeNormalizedStrings,
  evaluateArticleGrounding,
  generateAiNewsArticle,
} from "../src/services/ai/aiNewsService.js";
import { setAiProviderTransportForTesting } from "../src/services/ai/aiProvider.js";

const SMALL_BUSINESS_TOPIC = "How Digital Technology Is Helping Small Businesses in India";
const SMALL_BUSINESS_SOURCE = [
  "Small businesses increasingly use digital tools to manage daily operations.",
  "Online payments help businesses accept payments electronically.",
  "Digital inventory tools help track stock.",
  "Online platforms can help businesses reach customers beyond their local area.",
].join("\n");

afterEach(() => {
  setAiProviderTransportForTesting(null);
});

test("1. Prompts enforce factual grounding over requested Medium and Long word counts", async () => {
  const capturedCalls = [];
  setAiProviderTransportForTesting(async (params) => {
    capturedCalls.push(params);
    return {
      rawContent: JSON.stringify({
        headline: "Small Businesses in India Use Digital Tools for Daily Operations",
        alternativeHeadlines: ["Digital Tools Support Small Businesses in India"],
        summary:
          "Small businesses in India use digital tools for operations, electronic payments, inventory tracking, and wider customer reach.",
        content:
          "Small businesses increasingly use digital tools to manage daily operations. Online payments help them accept payments electronically, while digital inventory tools track stock and online platforms reach customers beyond local areas.",
        suggestedCategory: "Technology",
        suggestedKeywords: ["small businesses", "digital tools", "online payments"],
        seoTitle: "Digital Tools Help Small Businesses in India",
        seoDescription:
          "Small businesses use digital tools, online payments, inventory tracking, and online platforms.",
        sourceAttribution: "Based on user-supplied newsroom notes",
        suppliedFacts: [
          "Small businesses increasingly use digital tools to manage daily operations.",
          "Online payments help businesses accept payments electronically.",
        ],
        missingInformation: ["Specific business examples or regional statistics were not supplied."],
        unverifiedClaims: [],
      }),
    };
  });

  for (const articleLength of ["Medium", "Long"]) {
    await generateAiNewsArticle({
      organizationId: "",
      topic: SMALL_BUSINESS_TOPIC,
      sourceContent: SMALL_BUSINESS_SOURCE,
      language: "English",
      articleLength,
    });
  }

  assert.equal(capturedCalls.length, 2);
  for (const call of capturedCalls) {
    assert.ok(call.temperature <= 0.15);
    assert.match(call.systemPrompt, /Factual accuracy and strict grounding ALWAYS override requested article length/i);
    assert.match(call.systemPrompt, /unsupported statistics, percentages/i);
    assert.match(call.systemPrompt, /headline, alternativeHeadlines, summary, content, seoTitle, and seoDescription/i);
    assert.doesNotMatch(call.systemPrompt, /AI-composed prose/i);
    assert.match(call.userPrompt, /SOURCE-GROUNDING OVERRIDES WORD COUNT/i);
  }

  const longDirective = buildArticleLengthDirective("Long", {
    hasSourceMaterial: true,
    sourceTokenCount: 25,
  });
  assert.match(longDirective, /SOURCE-GROUNDING OVERRIDES WORD COUNT/);
  assert.match(longDirective, /concise article strictly bounded by the supplied facts/);

  // Title-Case headlines with grounded wording should NOT raise false-positive entity warnings
  const cleanTitleCase = evaluateArticleGrounding({
    topic: SMALL_BUSINESS_TOPIC,
    combinedSource: SMALL_BUSINESS_SOURCE,
    languageName: "English",
    raw: {
      headline: "Digital Technology Empowers Small Businesses in India",
      alternativeHeadlines: ["Small Businesses in India Adopt Digital Technology"],
      summary:
        "Small businesses in India are using digital tools, online payments, digital inventory tools, and online platforms.",
      content:
        "Small businesses increasingly use digital tools to manage daily operations. Online payments help businesses accept payments electronically while digital inventory tools help track stock.",
      seoTitle: "Digital Technology Helps Small Businesses in India",
      suppliedFacts: [
        "Small businesses increasingly use digital tools to manage daily operations.",
      ],
      missingInformation: [],
      unverifiedClaims: [],
    },
  });
  assert.deepEqual(cleanTitleCase.unverifiedClaims, []);
});

test("2. Flags unsupported percentages, dates, entities, and causal/trend claims without deleting valid prose", () => {
  const evaluated = evaluateArticleGrounding({
    topic: SMALL_BUSINESS_TOPIC,
    combinedSource: SMALL_BUSINESS_SOURCE,
    languageName: "English",
    raw: {
      headline: "MSME Revenue Surges 40% With Cashless Platforms",
      alternativeHeadlines: [
        "RBI Report Shows Digital Growth in 2025",
        "Digital Tools Support Small Businesses in India",
      ],
      summary:
        "Small businesses increasingly use digital tools to manage daily operations. Analysts say cashless transactions surged 42% in 2025.",
      content: [
        "Small businesses increasingly use digital tools to manage daily operations.",
        "Online payments help businesses accept payments electronically, and digital inventory tools prevent shortages according to experts at NITI Aayog.",
        "Urban shoppers now overwhelmingly order artisan crafts through specialized logistics hubs every weekend.",
      ].join("\n\n"),
      seoTitle: "MSME Digital Growth Reaches 40% in 2025",
      seoDescription:
        "Small businesses use online payments as RBI expands e-commerce support.",
      suppliedFacts: [
        "Online payments help businesses accept payments electronically.",
        "Digital inventory tools help track stock.",
      ],
      missingInformation: ["Specific case studies were not supplied."],
      unverifiedClaims: [],
    },
  });

  // Valid prose must NEVER be silently deleted
  assert.match(
    evaluated.content,
    /Small businesses increasingly use digital tools to manage daily operations\./
  );
  assert.match(evaluated.content, /Online payments help businesses accept payments electronically/);

  // Suspicious unsupported claims across headline, summary, body, and SEO fields must be flagged
  const joinedClaims = evaluated.unverifiedClaims.join("\n");
  assert.match(joinedClaims, /headline.*40%|MSME/i);
  assert.match(joinedClaims, /42%|2025/);
  assert.match(joinedClaims, /NITI|Aayog|according to experts|shortages/i);
  assert.match(joinedClaims, /outside supplied source facts/i);
  assert.equal(evaluated.requiresHumanVerification, true);
  assert.equal(evaluated.isAiGenerated, true);
});

test("3. Conservatively filters demonstrably unsupported suppliedFacts and deduplicates grounding warnings", () => {
  const evaluated = evaluateArticleGrounding({
    topic: SMALL_BUSINESS_TOPIC,
    combinedSource: SMALL_BUSINESS_SOURCE,
    languageName: "English",
    raw: {
      headline: "Small Businesses Adopt Digital Tools in India",
      summary: "Small businesses use digital tools and online payments in daily work.",
      content:
        "Small businesses increasingly use digital tools to manage daily operations. Digital inventory tools help track stock.",
      suppliedFacts: [
        "Online payments help businesses accept payments electronically.",
        "online payments help businesses accept payments electronically.",
        "Digital inventory tools help track stock.",
        "75% of retailers doubled annual revenue in 2025.",
        "RBI launched a new national banking portal.",
        "Monsoon rainfall exceeded seasonal averages across coastal farming districts.",
      ],
      missingInformation: [
        "No interview quotes provided.",
        "  no interview quotes provided. ",
        "Regional breakdown missing.",
      ],
      unverifiedClaims: [
        "Unverified market statistic cited.",
        "unverified market statistic cited.",
      ],
    },
  });

  assert.deepEqual(evaluated.suppliedFacts, [
    "Online payments help businesses accept payments electronically.",
    "Digital inventory tools help track stock.",
  ]);
  assert.deepEqual(evaluated.missingInformation, [
    "No interview quotes provided.",
    "Regional breakdown missing.",
  ]);
  assert.equal(
    evaluated.unverifiedClaims.filter((c) => /unverified market statistic/i.test(c)).length,
    1
  );

  const deduped = dedupeNormalizedStrings(["Alpha", "alpha", "  ALPHA  ", "Beta"], 10);
  assert.deepEqual(deduped, ["Alpha", "Beta"]);
});

test("4. Topic-only generation clearly marks preliminary draft attribution and missing source verification", async () => {
  let seenUserPrompt = "";
  setAiProviderTransportForTesting(async (params) => {
    seenUserPrompt = params.userPrompt;
    return {
      rawContent: JSON.stringify({
        headline: "Local Transit Electrification Budget Under Review",
        alternativeHeadlines: ["Council Considers Transit Electrification Budget"],
        summary: "The municipal council is reviewing a transit electrification budget topic.",
        content:
          "This preliminary draft outlines the municipal council urban transit electrification budget topic pending formal reporting.",
        sourceAttribution: "Based on verified government reports",
        suppliedFacts: [
          "Municipal council approves urban transit electrification budget",
          "The city committed $50 million in 2026 to buy 120 electric buses.",
        ],
        missingInformation: [],
        unverifiedClaims: [],
      }),
    };
  });

  const result = await generateAiNewsArticle({
    organizationId: "",
    topic: "Municipal council urban transit electrification budget",
    sourceContent: "",
    sourceUrl: "",
    language: "English",
    articleLength: "Medium",
  });

  assert.match(seenUserPrompt, /Topic-only preliminary draft/);
  assert.match(result.data.sourceAttribution, /Topic-only preliminary draft/i);
  assert.ok(
    result.data.missingInformation.some((item) =>
      /no external source material or URL was supplied/i.test(item)
    )
  );
  // Fabricated $50 million / 2026 / 120 claim filtered from suppliedFacts
  assert.equal(
    result.data.suppliedFacts.some((fact) => /50 million|2026|120/.test(fact)),
    false
  );
});

test("5. Preserves Gujarati Unicode cross-script grounding while flagging Gujarati ungrounded digits", () => {
  // Cross-script: English source -> Gujarati output
  const crossScript = evaluateArticleGrounding({
    topic: SMALL_BUSINESS_TOPIC,
    combinedSource: SMALL_BUSINESS_SOURCE,
    languageName: "Gujarati",
    raw: {
      headline: "ભારતમાં નાના વ્યવસાયોને ડિજિટલ ટેકનોલોજીથી મદદ",
      summary:
        "નાના વ્યવસાયો રોજિંદા કામકાજ, ઓનલાઈન ચુકવણી અને સ્ટોક ટ્રેકિંગ માટે ડિજિટલ સાધનોનો ઉપયોગ કરે છે.",
      content:
        "નાના વ્યવસાયો રોજિંદા કામકાજનું સંચાલન કરવા માટે ડિજિટલ સાધનોનો ઉપયોગ કરે છે. ઓનલાઈન ચુકવણી અને ઇન્વેન્ટરી સાધનો વ્યવસાયને મદદ કરે છે.",
      suppliedFacts: ["ઓનલાઈન ચુકવણી વ્યવસાયોને ઇલેક્ટ્રોનિક રીતે નાણાં સ્વીકારવામાં મદદ કરે છે."],
      missingInformation: [],
      unverifiedClaims: [],
    },
  });

  assert.equal(crossScript.unverifiedClaims.length, 0);
  assert.equal(crossScript.suppliedFacts.length, 1);

  // Same-script Gujarati with ungrounded Gujarati digits & unsupported sentence
  const gujaratiSource =
    "અમદાવાદના નાના વેપારીઓ રોજિંદા વ્યવહારો માટે ડિજિટલ ચુકવણી અને સ્ટોક સાધનોનો ઉપયોગ કરે છે.";
  const sameScriptGujarati = evaluateArticleGrounding({
    topic: "અમદાવાદમાં નાના વેપારીઓ માટે ડિજિટલ સાધનો",
    combinedSource: gujaratiSource,
    languageName: "Gujarati",
    raw: {
      headline: "અમદાવાદમાં નાના વેપારીઓ માટે ડિજિટલ સાધનોનો ઉપયોગ",
      summary:
        "અમદાવાદના વેપારીઓ ડિજિટલ ચુકવણી અને સ્ટોક સાધનો વાપરે છે. ૨૦૨૬ માં નફામાં ૩૫% વધારો થયો છે.",
      content:
        "અમદાવાદના નાના વેપારીઓ રોજિંદા વ્યવહારો માટે ડિજિટલ ચુકવણી વાપરે છે.\n\nસરકારે દરેક દુકાનને તાલીમ અને સબસિડી આપવાની મોટી યોજનાની જાહેરાત કરી છે તેવો અહેવાલ છે.",
      suppliedFacts: [
        "અમદાવાદના નાના વેપારીઓ રોજિંદા વ્યવહારો માટે ડિજિટલ ચુકવણી વાપરે છે.",
        "૨૦૨૬ માં ૩૫% વેચાણ વધ્યું.",
      ],
      missingInformation: [],
      unverifiedClaims: [],
    },
  });

  assert.deepEqual(sameScriptGujarati.suppliedFacts, [
    "અમદાવાદના નાના વેપારીઓ રોજિંદા વ્યવહારો માટે ડિજિટલ ચુકવણી વાપરે છે.",
  ]);
  const gujClaims = sameScriptGujarati.unverifiedClaims.join("\n");
  assert.match(gujClaims, /2026|35%/);
  assert.match(gujClaims, /outside supplied source facts/);

  // Same-script Urdu/Arabic RTL grounding check
  const urduSource = "لاہور کے چھوٹے تاجر روزمرہ کاروبار کے لیے آن لائن ادائیگی استعمال کرتے ہیں۔";
  const sameScriptUrdu = evaluateArticleGrounding({
    topic: "لاہور کے چھوٹے تاجروں میں آن لائن ادائیگی",
    combinedSource: urduSource,
    languageName: "Urdu",
    raw: {
      headline: "لاہور کے چھوٹے تاجروں میں آن لائن ادائیگی کا استعمال",
      summary: "تاجر روزمرہ کاروبار کے لیے آن لائن ادائیگی استعمال کرتے ہیں۔",
      content:
        "لاہور کے چھوٹے تاجر روزمرہ کاروبار کے لیے آن لائن ادائیگی استعمال کرتے ہیں۔\n\nرپورٹ کے مطابق ۲۰۲۶ میں منافع میں ۵۰% اضافہ ہوا۔",
      suppliedFacts: [
        "لاہور کے چھوٹے تاجر روزمرہ کاروبار کے لیے آن لائن ادائیگی استعمال کرتے ہیں۔",
      ],
      missingInformation: [],
      unverifiedClaims: [],
    },
  });
  assert.equal(sameScriptUrdu.suppliedFacts.length, 1);
  assert.match(sameScriptUrdu.unverifiedClaims.join("\n"), /2026|50%|outside supplied source facts/);
});

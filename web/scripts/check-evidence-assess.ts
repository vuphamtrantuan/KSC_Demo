/**
 * Pure check: fixture JSON → assessSubmission. No database.
 * Run from web/: npx tsx scripts/check-evidence-assess.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  assessSubmission,
  type AssessContext,
  type CompanyPostRef,
  type EvidenceSubmissionInput,
  type UrlLookupRow,
  type VerificationActionRow,
  type VerificationPostRow,
  type WindowRule,
} from "../src/lib/evidenceAssess";
import { fallbackCanonicalId, normalizeUrl } from "../src/lib/urlNormalize";

function load<T>(name: string): T {
  const file = path.join(process.cwd(), "data", `${name}.json`);
  return JSON.parse(readFileSync(file, "utf8")) as T;
}

function str(value: unknown): string {
  return value == null ? "" : String(value);
}

function strOrNull(value: unknown): string | null {
  const text = str(value).trim();
  return text ? text : null;
}

const evidence = load<Record<string, unknown>[]>("evidence_submissions");
const submissions: EvidenceSubmissionInput[] = evidence.map((row) => ({
  submission_id: str(row.submission_id),
  broker_id: str(row.broker_id),
  account_claim: strOrNull(row.account_claim),
  platform: str(row.platform),
  metric: str(row.metric),
  post_type_claim: strOrNull(row.post_type_claim),
  company_post_id: strOrNull(row.company_post_id),
  submitted_url: strOrNull(row.submitted_url),
  image_file: strOrNull(row.image_file),
  submitted_at: str(row.submitted_at),
  status: "PENDING",
}));

const companyPosts: CompanyPostRef[] = [
  ...load<Record<string, unknown>[]>("verification_company_posts").map((row) => ({
    company_post_id: str(row.company_post_id),
    platform: strOrNull(row.platform),
    approval: strOrNull(row.approval),
    post_url: strOrNull(row.source_url),
  })),
  ...load<Record<string, unknown>[]>("company_posts").map((row) => ({
    company_post_id: str(row.company_post_id),
    platform: strOrNull(row.platform),
    approval: strOrNull(row.approval),
    post_url: strOrNull(row.post_url),
  })),
];

const context: AssessContext = {
  urlLookup: load<UrlLookupRow[]>("url_lookup"),
  verificationPosts: load<VerificationPostRow[]>("verification_posts"),
  verificationActions: load<VerificationActionRow[]>("verification_actions"),
  submissions,
  existingPosts: [],
  companyPosts,
  rules: load<WindowRule[]>("rules"),
};

const mustInclude: Record<string, string[]> = {
  S01: [],
  S02: ["AUTHOR_MISMATCH", "DUPLICATE_CANONICAL_POST", "IMAGE_REUSED"],
  S03: ["DUPLICATE_CANONICAL_POST", "NEAR_DUPLICATE_IMAGE_SUSPECTED"],
  S04: [],
  S05: ["ACCESS_RESTRICTED"],
  S06: ["OUT_OF_WINDOW"],
  S07: ["IMAGE_CANONICAL_MISMATCH"],
  S08: ["ACCESS_DELETED"],
  S09: ["PUBLISHED_DAY_MISMATCH"],
  S10: [],
  S11: [],
  S12: [],
  S13: [],
  S14: ["IMAGE_REUSED"],
  S15: ["INVALID_URL", "MISSING_IMAGE"],
  S16: ["DUPLICATE_CANONICAL_POST", "POST_TYPE_MISMATCH"],
};

const exact = new Set(["S01", "S04", "S10", "S11", "S12", "S13"]);

let failed = 0;
for (const row of submissions) {
  const result = assessSubmission(row, context);
  const id = row.submission_id;
  const expected = mustInclude[id] ?? [];
  const missing = expected.filter((flag) => !result.flags.includes(flag));
  const extra = exact.has(id)
    ? result.flags
    : result.flags.filter((flag) => !expected.includes(flag));
  const problems: string[] = [];
  if (missing.length) problems.push(`missing ${missing.join("+")}`);
  if (exact.has(id) && extra.length) problems.push(`unexpected ${extra.join("+")}`);
  if (id === "S04" && !result.inWindow) problems.push("S04 should be in window");
  if (id === "S06" && result.inWindow) problems.push("S06 should be out of window");
  if (id === "S06" && result.hardBlocks.includes("OUT_OF_WINDOW")) {
    problems.push("OUT_OF_WINDOW must not hard-block");
  }
  if (id === "S01" && result.canonicalObjectId !== "POST_A") {
    problems.push(`canonical ${result.canonicalObjectId}`);
  }
  if (id === "S03" && result.canonicalObjectId !== "POST_A") {
    problems.push(`canonical ${result.canonicalObjectId}`);
  }
  if (id === "S16" && result.canonicalObjectId !== "POST_A") {
    problems.push(`canonical ${result.canonicalObjectId}`);
  }
  if ((id === "S05" || id === "S08" || id === "S15" || id === "S07" || id === "S02") && result.hardBlocks.length === 0) {
    problems.push("expected a hard block");
  }
  const mark = problems.length ? "FAIL" : "OK";
  if (problems.length) failed += 1;
  console.log(
    `${mark} ${id} canonical=${result.canonicalObjectId ?? "-"} inWindow=${result.inWindow} flags=${result.flags.join(",") || "-"} hard=${result.hardBlocks.join(",") || "-"}${problems.length ? ` :: ${problems.join("; ")}` : ""}${!exact.has(id) && extra.length ? ` :: extra ${extra.join("+")}` : ""}`,
  );
}

const normalizedFb = normalizeUrl(
  "https://www.Facebook.com/reel/999?fbclid=abc&utm_source=x#frag",
);
if (normalizedFb !== "https://www.facebook.com/reel/999") {
  failed += 1;
  console.log(`FAIL normalize ${normalizedFb}`);
}
if (fallbackCanonicalId("https://youtu.be/AbC") !== "AbC") {
  failed += 1;
  console.log("FAIL youtu.be canonical");
}
if (
  fallbackCanonicalId("https://www.youtube.com/watch?v=AbC&feature=share") !==
  "AbC"
) {
  failed += 1;
  console.log("FAIL youtube watch canonical");
}

function junkLike(
  id: string,
  at: string,
  broker = "MG002",
): EvidenceSubmissionInput {
  return {
    submission_id: id,
    broker_id: broker,
    account_claim: `${broker}-1`,
    platform: "Facebook",
    metric: "LIKE",
    post_type_claim: null,
    company_post_id: "CP301",
    submitted_url: "https://example.invalid/company/CP401",
    image_file: null,
    submitted_at: at,
    status: "PENDING",
  };
}

const firstJunk = junkLike("S1796868718093", "2026-12-10T09:11:00+07:00");
const secondJunk = junkLike("S1796868758994", "2026-12-10T09:12:00+07:00");
const otherBroker = junkLike("S-OTHER", "2026-12-10T09:13:00+07:00", "MG099");
const liveContext: AssessContext = {
  ...context,
  submissions: [...submissions, firstJunk, secondJunk, otherBroker],
};

function expectFlags(id: string, resultFlags: string[], expected: string[]) {
  const missing = expected.filter((flag) => !resultFlags.includes(flag));
  const extra = resultFlags.filter((flag) => !expected.includes(flag));
  if (missing.length || extra.length) {
    failed += 1;
    console.log(
      `FAIL ${id} flags=${resultFlags.join(",") || "-"} missing=${missing.join("+") || "-"} extra=${extra.join("+") || "-"}`,
    );
    return;
  }
  console.log(`OK ${id} flags=${resultFlags.join(",")}`);
}

const firstResult = assessSubmission(firstJunk, liveContext);
const secondResult = assessSubmission(secondJunk, liveContext);
const otherResult = assessSubmission(otherBroker, liveContext);
expectFlags(firstJunk.submission_id, firstResult.flags, [
  "INVALID_URL",
  "COMPANY_SOURCE_MISMATCH",
  "MISSING_IMAGE",
]);
expectFlags(secondJunk.submission_id, secondResult.flags, [
  "INVALID_URL",
  "COMPANY_SOURCE_MISMATCH",
  "DUPLICATE_ACTION",
  "MISSING_IMAGE",
]);
expectFlags(otherBroker.submission_id, otherResult.flags, [
  "INVALID_URL",
  "COMPANY_SOURCE_MISMATCH",
  "MISSING_IMAGE",
]);
if (!firstResult.hardBlocks.includes("INVALID_URL") || !firstResult.hardBlocks.includes("MISSING_IMAGE")) {
  failed += 1;
  console.log("FAIL first junk must hard-block verify");
}
if (!secondResult.hardBlocks.includes("DUPLICATE_ACTION")) {
  failed += 1;
  console.log("FAIL second junk duplicate must hard-block");
}
if (!secondResult.messages.some((line) => line.includes("S1796868718093"))) {
  failed += 1;
  console.log(`FAIL duplicate message ${secondResult.messages.join(" | ")}`);
}
const realPlatform = assessSubmission(
  {
    ...firstJunk,
    submission_id: "S-FB",
    submitted_url: "https://www.facebook.com/reel/999?fbclid=abc",
    image_file: "shot.png",
    company_post_id: "CP301",
  },
  liveContext,
);
if (realPlatform.flags.includes("INVALID_URL") || realPlatform.flags.includes("MISSING_IMAGE")) {
  failed += 1;
  console.log(`FAIL real platform URL ${realPlatform.flags.join(",")}`);
} else if (!realPlatform.flags.includes("URL_NOT_IN_LOOKUP")) {
  failed += 1;
  console.log(`FAIL expected lookup miss ${realPlatform.flags.join(",")}`);
} else {
  console.log(`OK S-FB flags=${realPlatform.flags.join(",")}`);
}

if (failed) {
  console.error(`\n${failed} case(s) failed`);
  process.exit(1);
}
console.log("\nAll S01–S16 checks passed");

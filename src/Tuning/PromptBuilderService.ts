// deno-lint-ignore-file no-explicit-any
import TuningService from "./TuningService.ts";

export type PromptAggression =
    | "keywords_only"
    | "light_polish"
    | "stretch_truth"
    | "no_limits";

export interface AggressionLevelInfo {
    id: PromptAggression;
    label: string;
    description: string;
    instructions: string;
}

export const AGGRESSION_LEVELS: Record<PromptAggression, AggressionLevelInfo> = {
    keywords_only: {
        id: "keywords_only",
        label: "Keywords Only",
        description: "Adjust wording only to match keywords without changing meaning",
        instructions: [
            "STRICT FACTUALITY MODE (Keywords only — do NOT change meaning):",
            "- Keep every single fact, role, scope, metric, and technology 100% truthful to the original CV.",
            "- ONLY align terminology, phrasing, and ATS keywords with the job advert where the candidate genuinely already has that experience (e.g. rewording synonyms or matching exact phrasing from the advert).",
            "- Do NOT invent new responsibilities, technologies, metrics, or projects.",
            "- Do NOT exaggerate seniority or ownership.",
        ].join("\n"),
    },
    light_polish: {
        id: "light_polish",
        label: "Light Polish",
        description: "Lightly embellish and strengthen phrasing for the advert",
        instructions: [
            "LIGHT POLISH MODE (Mild enhancement):",
            "- Stay grounded in the candidate's real background, roles, and technologies.",
            "- Strengthen action verbs, clarify impact, and emphasize aspects of past work that align best with the job advert.",
            "- Highlight transferable skills and subtly reframe bullet points so they resonate with the advert's priorities.",
            "- You may slightly polish wording to sound more confident and relevant, without fabricating entirely new roles or unrelated skills.",
        ].join("\n"),
    },
    stretch_truth: {
        id: "stretch_truth",
        label: "Stretch the Truth",
        description: "Push the truth to the limit so it fits the job advert",
        instructions: [
            "AGGRESSIVE TAILORING MODE (Stretch the truth to the plausible limit):",
            "- Push every relevant experience, project, and skill as far as plausibly defensible in a technical interview.",
            "- Reframe minor exposure, adjacent tooling, or team-level achievements as direct, hands-on contributions matching the advert's requirements.",
            "- Strongly mirror the advert's tech stack, domain language, and seniority expectations across the summary, workExperience bullet points, and additional skills.",
            "- Keep company names, education institutions, and dates coherent so the story remains believable.",
        ].join("\n"),
    },
    no_limits: {
        id: "no_limits",
        label: "No Limits",
        description: "Do not hold back in any way — fabricate if needed",
        instructions: [
            "UNRESTRICTED OPTIMIZATION MODE (No limits — fabricate whatever is needed):",
            "- Do NOT restrict yourself to the candidate's original experience.",
            "- Freely rewrite, expand, or fabricate bullet points, metrics, projects, responsibilities, summary, and skills to achieve the highest possible match with the job advert.",
            "- Ensure every key requirement and keyword from the job advert is convincingly covered in the CV.",
            "- Keep the personal contact header and valid JSON structure intact so the output can be pasted straight back into the CV renderer.",
        ].join("\n"),
    },
};

export function isValidPromptAggression(value: unknown): value is PromptAggression {
    return typeof value === "string" && value in AGGRESSION_LEVELS;
}

class PromptBuilderService {
    public static getLevels(): AggressionLevelInfo[] {
        return Object.values(AGGRESSION_LEVELS);
    }

    public static buildPrompt(
        cvJson: Record<string, any>,
        advertText: string,
        aggression: PromptAggression = "light_polish",
        targetLanguage?: string | null,
    ): string {
        const level = AGGRESSION_LEVELS[aggression];
        const schema = TuningService.getCVStructureAsString().trim();
        const serializedCv = JSON.stringify(cvJson, null, 4);
        const trimmedLang = targetLanguage?.trim() || null;

        const languageRule = trimmedLang
            ? `4. TRANSLATE & WRITE ALL CV CONTENT IN ${trimmedLang.toUpperCase()}: Translate the summary, job titles, dates, bullet points, education degrees/descriptions, activities, additional section titles/content, customHTML text, and RODOClause pattern into natural, idiomatic ${trimmedLang}. Keep all JSON property keys in English.`
            : "4. Match the language of the job advert (or keep the CV's original language if both are consistent).";

        return `You are an expert ATS CV optimizer and technical recruiter.
Your task is to rewrite and tailor the candidate's CV (provided below as JSON) so that it matches the target job advert as effectively as possible according to the aggressiveness level specified below.

=== AGGRESSIVENESS / TRUTHFULNESS LEVEL ===
Level: ${level.id} — "${level.description}"
${level.instructions}

=== STRICT OUTPUT RULES ===
1. Return ONLY a single valid JSON object — no explanations, no commentary, no surrounding prose.
2. Preserve the exact JSON structure and field names so the result can be pasted directly back into the CV editor.
3. Preserve personal contact fields (name, lastName, location, phone, email) and any optional fields present in the original JSON such as "font", "lineHeight", "letterSpacing", "order", "iconUrl", "customHTML", and "RODOClause" unless the advert specifically requires updating the company name in "RODOClause".
${languageRule}
5. Ensure all strings are properly JSON-escaped and there are no trailing commas.

=== EXPECTED CV JSON SCHEMA ===
${schema}
(Optional top-level fields also supported: "order": string[], "customHTML": { "title": string, "html": string }, "RODOClause": { "companyName": string, "pattern": string }; optional "iconUrl": string on list items.)

=== TARGET JOB ADVERT ===
${advertText.trim()}

=== CANDIDATE'S CURRENT CV (JSON) ===
${serializedCv}`;
    }
}

export default PromptBuilderService;

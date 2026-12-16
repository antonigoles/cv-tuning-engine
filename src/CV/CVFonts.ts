export interface CVFontConfig {
    name: string;
    label: string;
    cssFamily: string;
    googleFontsHref: string | null;
}

export const SUPPORTED_CV_FONTS: readonly CVFontConfig[] = [
    {
        name: "Arial",
        label: "Arial (Classic)",
        cssFamily: '"Arial", Helvetica, sans-serif',
        googleFontsHref: null,
    },
    {
        name: "Inter",
        label: "Inter (Modern Sans)",
        cssFamily: '"Inter", sans-serif',
        googleFontsHref:
            "https://fonts.googleapis.com/css2?family=Inter:wght@300..800&display=swap",
    },
    {
        name: "Open Sans",
        label: "Open Sans (Clean Sans)",
        cssFamily: '"Open Sans", sans-serif',
        googleFontsHref:
            "https://fonts.googleapis.com/css2?family=Open+Sans:ital,wght@0,300..800;1,300..800&display=swap",
    },
    {
        name: "Lato",
        label: "Lato (Warm Sans)",
        cssFamily: '"Lato", sans-serif',
        googleFontsHref:
            "https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,300;0,400;0,700;0,900;1,400&display=swap",
    },
    {
        name: "Roboto",
        label: "Roboto (Geometric Sans)",
        cssFamily: '"Roboto", sans-serif',
        googleFontsHref:
            "https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,300;0,400;0,500;0,700;1,400&display=swap",
    },
    {
        name: "Source Sans 3",
        label: "Source Sans 3 (Editorial Sans)",
        cssFamily: '"Source Sans 3", sans-serif',
        googleFontsHref:
            "https://fonts.googleapis.com/css2?family=Source+Sans+3:ital,wght@0,300..800;1,400&display=swap",
    },
    {
        name: "Merriweather",
        label: "Merriweather (Executive Serif)",
        cssFamily: '"Merriweather", Georgia, serif',
        googleFontsHref:
            "https://fonts.googleapis.com/css2?family=Merriweather:ital,wght@0,300;0,400;0,700;1,400&display=swap",
    },
    {
        name: "Georgia",
        label: "Georgia (Classic Serif)",
        cssFamily: 'Georgia, "Times New Roman", serif',
        googleFontsHref: null,
    },
    {
        name: "Times New Roman",
        label: "Times New Roman (Traditional Serif)",
        cssFamily: '"Times New Roman", Times, serif',
        googleFontsHref: null,
    },
    {
        name: "JetBrains Mono",
        label: "JetBrains Mono (Developer Mono)",
        cssFamily: '"JetBrains Mono", monospace',
        googleFontsHref:
            "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&display=swap",
    },
] as const;

export const DEFAULT_CV_FONT = SUPPORTED_CV_FONTS[0];
export const DEFAULT_LINE_HEIGHT = 1.35;
export const DEFAULT_LETTER_SPACING = 0;

export function resolveCVFont(fontName?: string | null): CVFontConfig {
    if (!fontName || typeof fontName !== "string") {
        return DEFAULT_CV_FONT;
    }
    const normalized = fontName.trim().toLowerCase();
    return (
        SUPPORTED_CV_FONTS.find((f) => f.name.toLowerCase() === normalized) ??
        DEFAULT_CV_FONT
    );
}

export function resolveLineHeight(value?: unknown): number {
    const num = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(num)) return DEFAULT_LINE_HEIGHT;
    return Math.round(Math.min(2.5, Math.max(0.9, num)) * 100) / 100;
}

export function resolveLetterSpacing(value?: unknown): number {
    const num = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(num)) return DEFAULT_LETTER_SPACING;
    return Math.round(Math.min(5, Math.max(-1, num)) * 100) / 100;
}

export function buildFontLinkTag(font: CVFontConfig): string {
    if (!font.googleFontsHref) return "";
    return `<link href="${font.googleFontsHref}" rel="stylesheet">`;
}

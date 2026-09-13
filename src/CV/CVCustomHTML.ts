import CVSection from "./CVSection.ts"
import { TemplatePaths, TemplateService } from "./TemplateService.ts";

type CVCustomHTMLData = {
    "TITLE": string,
    "HTML": string
}

class CVCustomHTML implements CVSection {
    private data: CVCustomHTMLData;

    constructor(data: CVCustomHTMLData) {
        this.data = data;
    }

    renderFromTemplate(): Promise<string> {
        return TemplateService.renderFromTemplate(
            TemplatePaths.CUSTOM_HTML_SECTION,
            this.data
        );
    }

    toJSON() {
        return {
            title: this.data.TITLE,
            data: this.data.HTML
        };
    }

    toText(): string {
        return `${this.data.TITLE}: ${this.data.HTML}`
    }
}

export default CVCustomHTML
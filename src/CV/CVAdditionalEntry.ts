import CVSimpleListSectionElement from "./CVSimpleListSectionElement.ts";
import { TemplateService } from "./TemplateService.ts";

type CVAdditionalEntryData = {
    title: string,
    content: string
}

class CVAdditionalEntry extends CVSimpleListSectionElement {
    private additionalEntryData: any;

    override toJSON(): any {
        return this.additionalEntryData;
    }

    constructor(data: CVAdditionalEntryData) {
        super({            
            "ELEMENT_TITLE": TemplateService.escapeHtml(data.title),
            "ELEMENT_CONTENT": TemplateService.escapeHtml(data.content),
        });
        this.additionalEntryData = data;
    }
}

export default CVAdditionalEntry;
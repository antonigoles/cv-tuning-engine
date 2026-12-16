import Serializable from '../Serializable.ts';
import Renderable from './Renderable.ts';
import { TemplatePaths, TemplateService } from './TemplateService.ts';

type CVListSectionElementData = {
    "SECTION_HEADER_LEFT_TOP": string,
    "SECTION_HEADER_LEFT_BOTTOM": string,
    "SECTION_HEADER_RIGHT_TOP": string,
    "SECTION_HEADER_RIGHT_BOTTOM": string,
    "SECTION_DESCRIPTION": string,
    "SECTION_HEADER_LEFT_ICON_URL"?: string,
    "SECTION_HEADER_LEFT_ICON_DISPLAY"?: string,
}

abstract class CVListSectionElements implements Renderable, Serializable {    
    private data: CVListSectionElementData;
    
    constructor(data: CVListSectionElementData) {
        const safeIconUrl = TemplateService.sanitizeImageUrl(data["SECTION_HEADER_LEFT_ICON_URL"]);
        this.data = {
            "SECTION_HEADER_LEFT_TOP": TemplateService.escapeHtml(data["SECTION_HEADER_LEFT_TOP"]),
            "SECTION_HEADER_LEFT_BOTTOM": TemplateService.escapeHtml(data["SECTION_HEADER_LEFT_BOTTOM"]),
            "SECTION_HEADER_RIGHT_TOP": TemplateService.escapeHtml(data["SECTION_HEADER_RIGHT_TOP"]),
            "SECTION_HEADER_RIGHT_BOTTOM": TemplateService.escapeHtml(data["SECTION_HEADER_RIGHT_BOTTOM"]),
            "SECTION_DESCRIPTION": data["SECTION_DESCRIPTION"],
            "SECTION_HEADER_LEFT_ICON_URL": safeIconUrl,
            "SECTION_HEADER_LEFT_ICON_DISPLAY": safeIconUrl ? "inherit" : "none",
        };
    }

    abstract toJSON(): any;

    abstract toText(): string;
    
    async renderFromTemplate(): Promise<string> {
        return await TemplateService.renderFromTemplate(
            TemplatePaths.LIST_SECTION_ELEMENT, 
            this.data
        );
    }
}

export default CVListSectionElements;
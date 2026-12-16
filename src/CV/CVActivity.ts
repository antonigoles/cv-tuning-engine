import CVListSectionElements from "./CVListSectionElement.ts";
import { TemplateService } from "./TemplateService.ts";

type CVActivitiesData = {
    title: string,
    subtitle: string,
    location: string,
    date: string,
    description: string,
    iconUrl?: string
}

class CVActivity extends CVListSectionElements {
    private activityData: any;

    override toJSON(): any {
        return this.activityData;
    }

    toText(): string {
        let textLines = `${this.activityData.title}\n`
        textLines += `${this.activityData.subtitle}\n`;
        textLines += `${this.activityData.location}\n`
        textLines += `${this.activityData.date}`
        textLines += `- ${this.activityData.description}\n`;
        return textLines;
    }

    constructor(data: CVActivitiesData) {
        super({            
            "SECTION_HEADER_LEFT_TOP": data.title,
            "SECTION_HEADER_LEFT_BOTTOM": data.subtitle,
            
            "SECTION_HEADER_RIGHT_TOP": data.location,
            "SECTION_HEADER_RIGHT_BOTTOM": data.date,

            "SECTION_DESCRIPTION": TemplateService.escapeHtml(data.description),
            "SECTION_HEADER_LEFT_ICON_URL": data.iconUrl
        });
        this.activityData = data;
    }
}

export default CVActivity;
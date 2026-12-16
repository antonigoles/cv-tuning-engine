// deno-lint-ignore-file no-explicit-any
import CV from "./CV.ts";
import CVActivitiesSection from "./CVActivitiesSection.ts";
import CVActivity from "./CVActivity.ts";
import CVAdditionalEntry from "./CVAdditionalEntry.ts";
import CVAdditionalSection from "./CVAdditionalSection.ts";
import CVCustomHTML from "./CVCustomHTML.ts";
import CVEducation from "./CVEducation.ts";
import CVEducationSection from "./CVEducationSection.ts";
import CVRodoClause from "./CVRodoClause.ts";
import CVSection from "./CVSection.ts";
import CVWorkExperience from "./CVWorkExperience.ts";
import CVWorkSection from "./CVWorkSection.ts";



class CVFactory  {
    public static fromJSON(data: {[key: string]: any}): CV {
        const cv = new CV(
            data.name ?? "No Name",
            data.lastName ?? "",
            data.location ?? "Nowhere",
            data.phone ?? "+0 000 000 000",
            data.email ?? "example@email.com",
            data.summary ?? "",
            data.font ?? "Arial",
            data.lineHeight,
            data.letterSpacing
        );

        const section_order = data.order ?? [];
        const sections:  {[key: string]: CVSection} = {};
        
        if (data.workExperience && Array.isArray(data.workExperience)) {
            const workSection = new CVWorkSection();
            for (const workExpJSON of data.workExperience) {
                workSection.addElement(new CVWorkExperience({
                    company: workExpJSON.company,
                    jobTitle: workExpJSON.jobTitle,
                    location: workExpJSON.location,
                    date: workExpJSON.date,
                    bulletPoints: workExpJSON.bulletPoints,
                    iconUrl: workExpJSON['iconUrl'],
                }));
            }
            sections['workExperience'] = workSection;
        }

        if (data.education && Array.isArray(data.education)) {
            const educationSection = new CVEducationSection();
            for (const education of data.education) {
                educationSection.addElement(new CVEducation({
                    schoolName: education.schoolName,
                    degree: education.degree,
                    location: education.location,
                    date: education.date,
                    description: education.description,
                    iconUrl: education['iconUrl'],
                }));
            }
            sections['education'] = educationSection;
        }

        if (data.activities && Array.isArray(data.activities)) {
            const activitiesSection = new CVActivitiesSection();
            for (const activity of data.activities) {
                activitiesSection.addElement(new CVActivity({
                    title: activity.title,
                    subtitle: activity.subtitle,
                    location: activity.location,
                    date: activity.date,
                    description: activity.description,
                    iconUrl: activity['iconUrl'],
                }));
            }
            sections['activities'] = activitiesSection;
        }

        if (data.additional && Array.isArray(data.additional)) {
            const additionalSection = new CVAdditionalSection();
            for (const additional of data.additional) {
                additionalSection.addElement(new CVAdditionalEntry({
                    title: additional.title,
                    content: additional.content,
                }));
            }
            sections['additional'] = additionalSection;
        }

        if (data.RODOClause) {
            const rodo = new CVRodoClause({
                "COMPANY_NAME": data.RODOClause.companyName,
                "PATTERN": data.RODOClause.pattern,
            })
            sections['RODOClause'] = rodo;
        }

        if (data.customHTML) {
            const customHTML = new CVCustomHTML({
                "TITLE": data.customHTML.title,
                "HTML": data.customHTML.html,
            })
            sections['customHTML'] = customHTML;
        }

        for (const section of section_order) {
            if (!sections[section]) {
                continue;
            }
            cv.addSection(sections[section]);
            delete sections[section];
        }

        for (const sectionName in sections) {
            cv.addSection(sections[sectionName]);
        }

        return cv;
    }
}

export default CVFactory;
import CV from "../CV/CV.ts";
import Advert from "../Tuning/Advert.ts";
import TuningService from "../Tuning/TuningService.ts";
import LLMDriver from "./LLMDriver.ts";
import OllamaStreamer from "./OllamaStreamer.ts";

/**
Notes on this solution:

*/


class OllamaDriver implements LLMDriver {
    private model: string;

    constructor(model: string = 'phi') {
        this.model = model
    }

    private transformInput(cv: CV, advert: Advert): string {
        const cvAsTextJSON = JSON.stringify(cv.toJSON(), null, 4);
        const messageFromUser = 
`You are an assistant that edits resumes in JSON format to tailor them to a specific job advert.  
You receive two inputs:  
1. A resume in JSON format.  
2. A job advert text.  

Your task is to:    
- Insert keywords and phrases from the job advert naturally and appropriately.  
- Keep all factual details unchanged (e.g., dates, job titles, company names, degrees, certifications).  
- Do not invent new jobs, degrees, or skills the candidate does not have.  
- Ensure the output remains valid JSON with the same structure as the input.  
- Make sure to not edit the json structure of the input, no matter what, you can only edit values of fields and not the fields themselves!
- Do not add extra commentary, only return the updated JSON. 

Resume JSON:
${cvAsTextJSON}

Job Advert:
${advert.getTextContent()}
`


        return messageFromUser
    }

    async sendToLLM(cv: CV, advert: Advert): Promise<string> {
        const messageFromUser = await this.transformInput(cv, advert);

        const completion = await OllamaStreamer.generateFromModel(this.model, messageFromUser);
        
        const cleanedData = completion.replaceAll(/<think>[\s\S]*?<\/think>/g, '');
        return cleanedData;
    }

}

export default OllamaDriver;
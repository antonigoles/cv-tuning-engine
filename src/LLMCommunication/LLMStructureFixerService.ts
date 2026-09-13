import Env from "../Core/Env.ts";
import OllamaStreamer from "./OllamaStreamer.ts";

class LLMStructureFixerService {
    public static async fixToJSON(input: string): Promise<string> {
        return await OllamaStreamer.generateFromModel(
            Env.getModelName(),
            `
            Take the broken JSON file below and fix it appropriately:
            ${input}
            `
        )
    }
}

export default LLMStructureFixerService;
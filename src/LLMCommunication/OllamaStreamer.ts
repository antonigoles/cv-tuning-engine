import Env from "../Core/Env.ts";

class OllamaStreamer {
    public static async generateFromModel(model: string, prompt: string): Promise<string> {
        const response = await fetch(`${Env.getOllamaURL()}/api/generate`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model,
                prompt,
                stream: true,
                options: {
                    "temperature": 0.1
                }
            })
        });

        if (!response.body) {
            throw new Error("No response body received from server");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullOutput = "";
        let buff = "";

        while (true) {
            const { value, done } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            const lines = chunk.split("\n").filter(Boolean);

            for (let i = 0; i<lines.length; i++) {
                const line = lines[i];
                try {
                    buff += line;
                    const json = JSON.parse(buff);
                    const content = json.response ?? ""; // or json.message?.content
                    await Deno.stdout.write(new TextEncoder().encode(content)); // live output
                    fullOutput += content;
                    buff = "";
                } catch {
                   // Error parsing line, passing it into the buffer
                    continue;
                }
            }
        }

        if (buff) {
            try {
               const json = JSON.parse(buff);
                const content = json.response ?? ""; // or json.message?.content
                await Deno.stdout.write(new TextEncoder().encode(content)); // live output
                fullOutput += content;
            } catch (error) {
                console.log("Major parsing error: ", error)
            }
        }

        return fullOutput;
    }
}

export default OllamaStreamer;
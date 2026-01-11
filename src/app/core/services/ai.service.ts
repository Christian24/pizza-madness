import { Injectable, inject, signal } from '@angular/core';
import { CartService } from './cart.service';
import { MenuService, Pizza } from './menu.service';
import { FilesetResolver, LlmInference } from '@mediapipe/tasks-genai';

interface AiCommand {
    action: 'add_to_cart';
    item: string;
    mods?: string[];
}

@Injectable({
    providedIn: 'root'
})
export class AiService {
    private cartService = inject(CartService);
    private menuService = inject(MenuService);

    private llmInference: LlmInference | null = null;
    public isModelLoaded = signal(false);

    constructor() {
        this.init();
    }

    async init() {
        console.log('Initializing AI Service...');
        try {
            const genai = await FilesetResolver.forGenAiTasks(
                'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-genai/wasm'
            );

            this.llmInference = await LlmInference.createFromOptions(genai, {
                baseOptions: {
                    modelAssetPath: '/assets/models/gemma3-270m-it-q8-web.task'
                },
                maxTokens: 500, // Increased slightly for JSON overhead
                topK: 40,
                temperature: 0.4, // Lower temperature for more deterministic JSON
                randomSeed: 101
            });

            this.isModelLoaded.set(true);
            console.log('Gemma 3 Model Loaded Successfully via MediaPipe!');
        } catch (e) {
            console.error('Failed to load Gemma 3 (MediaPipe):', e);
            this.isModelLoaded.set(false);
        }
    }

    async chat(message: string): Promise<string> {
        if (!this.isModelLoaded() || !this.llmInference) {
            return "Model not loaded yet. Please wait.";
        }

        // Single-Turn Few-Shot Pattern
        // We treat the interaction as a pattern completion task rather than a chat.
        const prompt = `<start_of_turn>user
You are a pizza ordering assistant. You MUST output a JSON command for every order. Do not chat.

Menu: Margherita, Salami, Funghi, Hawaii.
Ingredients: Cheese, Tomato Sauce, Salami, Mushrooms, Ham, Pineapple, Onions, Olives.

Format: <COMMAND>{"action": "add_to_cart", "item": "Name", "mods": ["+Ing", "-Ing"]}</COMMAND>

Examples:
Input: I want a Salami with mushrooms
Output: <COMMAND>{"action": "add_to_cart", "item": "Salami", "mods": ["+Mushrooms"]}</COMMAND>

Input: Funghi without cheese
Output: <COMMAND>{"action": "add_to_cart", "item": "Funghi", "mods": ["-Cheese"]}</COMMAND>

Input: ${message}
Output:<end_of_turn>
<start_of_turn>model
`;

        try {
            const fullResponse = await this.llmInference.generateResponse(prompt);
            console.log("Raw USER Msg:", message);
            console.log("Raw AI Response:", fullResponse);

            // Extract and execute command
            const cleanResponse = this.processResponse(fullResponse);
            return cleanResponse;
        } catch (e) {
            console.error('Inference error:', e);
            return "Sorry, I had trouble thinking about that.";
        }
    }

    private processResponse(response: string): string {
        const commandRegex = /<COMMAND>(.*?)<\/COMMAND>/s;
        const match = response.match(commandRegex);

        if (match && match[1]) {
            try {
                const jsonStr = match[1].trim();
                const command = JSON.parse(jsonStr) as AiCommand;

                if (command.action === 'add_to_cart') {
                    this.executeAddToCart(command);
                }

                // Return the text part (everything before the command)
                return response.replace(commandRegex, '').trim();
            } catch (e) {
                console.error("Failed to parse JSON command:", e);
                return response.replace(commandRegex, '').trim() + " (I tried to process your order but got confused 😵‍💫)";
            }
        }

        return response;
    }

    private executeAddToCart(command: AiCommand) {
        // We still need to map the string item name to our actual Pizza object
        let pizzas: Pizza[] = [];
        this.menuService.getPizzas().subscribe(p => pizzas = p);

        const targetPizza = pizzas.find(p =>
            p.name.toLowerCase() === command.item.toLowerCase()
        );

        if (targetPizza) {
            this.cartService.addToCart(targetPizza, command.mods || []);
        } else {
            console.warn("AI tried to order unknown pizza:", command.item);
        }
    }
}

import { Injectable, inject, signal } from '@angular/core';
import { CartService } from './cart.service';
import { MenuService, Pizza } from './menu.service';
import { pipeline, env } from '@huggingface/transformers';
import { z } from 'zod';

// Define the Schema with rich descriptions for the AI
const CartOrderSchema = z.object({
    action: z.literal('add_to_cart').describe('The action to perform. Always "add_to_cart".'),
    item: z.string().describe('The name of the pizza. Must match one of the available menu items exactly.'),
    quantity: z.number().int().positive().describe('The number of pizzas to order. Default is 1.'),
    mods: z.array(z.string()).describe('List of modifications. Examples: "+Onions", "-Cheese". Empty array if none.')
});

type AiCommand = z.infer<typeof CartOrderSchema>;

@Injectable({
    providedIn: 'root'
})
export class AiService {
    private cartService = inject(CartService);
    private menuService = inject(MenuService);

    private generator: any = null;
    public isModelLoaded = signal(false);
    public loadingText = signal('');

    // Target the Standard Gemma 3 270M Instruct (ONNX)
    private modelId = 'onnx-community/gemma-3-270m-it-ONNX';

    constructor() {
        this.init();
    }

    async init() {
        console.log('Initializing AI Service (Transformers.js)...');
        this.loadingText.set('Loading Gemma 3 270M...');

        // Skip local model checks since we are pulling from HF
        env.allowLocalModels = false;
        env.useBrowserCache = true;

        try {
            // Initialize text-generation pipeline
            this.generator = await pipeline('text-generation', this.modelId, {
                device: 'webgpu',
                progress_callback: (x: any) => {
                    if (x.status === 'progress') {
                        const pct = Math.round(x.progress * 100);
                        this.loadingText.set(`Loading model: ${pct}%`);
                    }
                }
            });

            this.isModelLoaded.set(true);
            this.loadingText.set('Ready!');
            console.log('Gemma 3 270M Loaded Successfully!');
        } catch (e) {
            console.error('Failed to load Transformers.js pipeline:', e);
            this.loadingText.set('Failed to load model.');
            this.isModelLoaded.set(false);
        }
    }

    async chat(message: string): Promise<string> {
        if (!this.isModelLoaded() || !this.generator) {
            return "Model not loaded yet. Please wait.";
        }

        // 1. Build Dynamic Menu Context
        let pizzas: Pizza[] = [];
        let ingredients: import('./menu.service').Ingredient[] = [];

        this.menuService.getPizzas().subscribe(p => pizzas = p);
        this.menuService.getIngredients().subscribe(i => ingredients = i);

        const pizzaNames = pizzas.map(p => p.name).join(', ');
        const ingredientNames = ingredients.map(i => i.name).join(', ');

        // 2. Construct Prompt using Zod Schema Description
        // We provide the TypeScript-like schema definition to the model.
        const messages = [
            {
                role: "user",
                content: `You are a pizza waiter. Strict JSON only.
Menu: ${pizzaNames}.
Ingredients: ${ingredientNames}.

Output Schema: ${CartOrderSchema.toJSONSchema()}

Examples:
User: "One Salami"
JSON: {"action": "add_to_cart", "item": "Salami", "quantity": 1, "mods": []}

User: "Margherita with extra onions and no cheese"
JSON: {"action": "add_to_cart", "item": "Margherita", "quantity": 1, "mods": ["+Onions", "-Cheese"]}

User: "${message}"
JSON:`
            }
        ];

        try {
            console.log("Gemma 3 Messages:", JSON.stringify(messages));

            // Pass the array directly. Transformers.js v3 handles the chat template.
            const output = await this.generator(messages, {
                max_new_tokens: 128,
                do_sample: false, // Greedy
                return_full_text: false
            });

            // When input is chat messages, output is usually a list containing the generated response
            // or the full conversation depending on version. We inspect the log.
            // Typically: [{ generated_text: [{role: 'user'...}, {role: 'assistant', content: '...'}] }]
            // OR just the text string if return_full_text is false?
            // V3 behavior with chat inputs often returns the *full generated chat*.
            // Let's assume we get the full generated text object and extract the last message.

            console.log("Raw Gemma 3 Output Object:", output);

            let responseText = "";

            if (Array.isArray(output) && output.length > 0) {
                const first = output[0];
                if (typeof first === 'object' && 'generated_text' in first) {
                    // It returns the full list of messages including the response
                    const gen = first.generated_text;
                    if (Array.isArray(gen)) {
                        const lastMsg = gen[gen.length - 1];
                        if (lastMsg.role === 'assistant') {
                            responseText = lastMsg.content;
                        }
                    } else if (typeof gen === 'string') {
                        responseText = gen;
                    }
                }
            }

            console.log("Parsed AI Response Text:", responseText);

            // 3. Parse Output
            // Look for JSON-like structure
            const jsonRegex = /\{.*?\}/s;
            const match = responseText.match(jsonRegex);

            if (match) {
                try {
                    const rawJson = JSON.parse(match[0]);

                    // Validate with Zod
                    const validationResult = CartOrderSchema.safeParse(rawJson);

                    if (validationResult.success) {
                        const command = validationResult.data;
                        this.executeCommand(command);
                        return `Added ${command.quantity}x ${command.item} to cart!`;
                    } else {
                        console.error("Zod Validation Failed:", validationResult.error);
                        return "I understood, but the order structure was invalid.";
                    }

                } catch (e) {
                    console.error("Failed to parse JSON:", e);
                }
            }

            // Fallback: Return text if no JSON found (maybe it was a question)
            return responseText.replace(/<.*?>/g, '').trim() || "Can you repeat that?";

        } catch (e) {
            console.error('Inference error:', e);
            return "Sorry, I had trouble thinking about that intent.";
        }
    }

    private executeCommand(cmd: AiCommand) {
        let pizzas: Pizza[] = [];
        this.menuService.getPizzas().subscribe(p => pizzas = p);

        const targetPizza = pizzas.find(p =>
            p.name.toLowerCase() === cmd.item.toLowerCase()
        );

        if (targetPizza) {
            const qty = cmd.quantity || 1;
            for (let i = 0; i < qty; i++) {
                this.cartService.addToCart(targetPizza, cmd.mods || []);
            }
        } else {
            console.warn("AI tried to order unknown pizza:", cmd.item);
        }
    }
}

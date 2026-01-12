import { Injectable, inject, signal } from '@angular/core';
import { CartService } from './cart.service';
import { MenuService, Pizza } from './menu.service';
import { pipeline, env } from '@huggingface/transformers';
import { z } from 'zod';

// Note: CartOrderSchema and AiCommand are now dynamically created inside the service to reflect current menu data.

@Injectable({
    providedIn: 'root'
})
export class AiService {
    private cartService = inject(CartService);
    private menuService = inject(MenuService);

    private generator: any = null;
    public isModelLoaded = signal(false);
    public loadingText = signal('');

    // Target the Granite 4.0 350M Instruct (ONNX)
    private modelId = 'onnx-community/granite-4.0-350m-ONNX';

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
                dtype: 'q4', // Use 4-bit quantization to reduce size (~475MB instead of 1.5GB)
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

        // 2. Define Dynamic Zod Schema for strict validation
        const pizzaEnum = pizzas.map(p => p.name) as [string, ...string[]];
        const ingredientEnum = ingredients.map(i => i.name);

        // Allowed modifications: +Ingredient and -Ingredient
        const modEnum = [
            ...ingredientEnum.map(i => `+${i}`),
            ...ingredientEnum.map(i => `-${i}`)
        ] as [string, ...string[]];

        const DynamicCartOrderSchema = z.object({
            action: z.literal('add_to_cart').describe('The action to perform. Always "add_to_cart".'),
            item: z.enum(pizzaEnum).describe('The name of the pizza.'),
            quantity: z.number().int().positive().default(1).describe('The number of pizzas to order.'),
            mods: z.array(z.enum(modEnum)).default([]).describe('Modifications: "+Ingredient" or "-Ingredient".')
        });

        const pizzaNames = pizzas.map(p => p.name).join(', ');
        const ingredientNames = ingredients.map(i => i.name).join(', ');

        // 2. Construct Prompt using Zod Schema Description
        // We provide the TypeScript-like schema definition to the model.
        const messages = [
            {
                role: "system",
                content: `You are a pizza waiter. Convert user orders into JSON based on the menu and schema.
Menu: ${pizzaNames}.
Ingredients: ${ingredientNames}.

JSON Schema:
${JSON.stringify(z.toJSONSchema(DynamicCartOrderSchema))}`
            },
            // Few-shot examples in conversation format
            { role: "user", content: "One Salami" },
            { role: "assistant", content: '{"action": "add_to_cart", "item": "Salami", "quantity": 1, "mods": []}' },

            { role: "user", content: "three margheritas" },
            { role: "assistant", content: '{"action": "add_to_cart", "item": "Margherita", "quantity": 3, "mods": []}' },

            { role: "user", content: "Salami with extra ham" },
            { role: "assistant", content: '{"action": "add_to_cart", "item": "Salami", "quantity": 1, "mods": ["+Ham"]}' },

            { role: "user", content: "Margherita with onions" },
            { role: "assistant", content: '{"action": "add_to_cart", "item": "Margherita", "quantity": 1, "mods": ["+Onions"]}' },

            { role: "user", content: "One Funghi without mushrooms" },
            { role: "assistant", content: '{"action": "add_to_cart", "item": "Funghi", "quantity": 1, "mods": ["-Mushrooms"]}' },

            { role: "user", content: "five Hawaii with extra pineapple and no ham" },
            { role: "assistant", content: '{"action": "add_to_cart", "item": "Hawaii", "quantity": 5, "mods": ["+Pineapple", "-Ham"]}' },

            { role: "user", content: "Margherita with extra onions and no cheese" },
            { role: "assistant", content: '{"action": "add_to_cart", "item": "Margherita", "quantity": 1, "mods": ["+Onions", "-Cheese"]}' },

            // The actual user task
            { role: "user", content: message }
        ];

        try {
            console.log("Granite 4.0 Messages:", JSON.stringify(messages));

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

            console.log("Raw Granite 4.0 Output Object:", output);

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

                    // Validate with Dynamic Zod Schema
                    const validationResult = DynamicCartOrderSchema.safeParse(rawJson);

                    if (validationResult.success) {
                        const command = validationResult.data;
                        this.executeCommand(command);
                        return `Added ${command.quantity}x ${command.item} to cart!`;
                    } else {
                        console.error("Zod Validation Failed:", validationResult.error);
                        return "I understood, but the order contained items or options not on our menu.";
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

    private executeCommand(cmd: any) {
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

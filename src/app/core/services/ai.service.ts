import { Injectable, inject, signal } from '@angular/core';
import { CartService } from './cart.service';
import { MenuService, Pizza } from './menu.service';
import { env, pipeline, type ProgressInfo } from '@huggingface/transformers';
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
    public isModelLoading = signal(true);
    public loadingProgress = signal(0);
    public loadingText = signal('');

    // Target the Granite 4.0 350M Instruct (ONNX)
    private modelId = 'onnx-community/granite-4.0-350m-ONNX';

    constructor() {
        this.init();
    }

    async init() {
        console.log('Initializing AI Service (Transformers.js)...');
        this.isModelLoaded.set(false);
        this.isModelLoading.set(true);
        this.loadingProgress.set(0);
        this.loadingText.set('Preparing the AI model...');

        // Skip local model checks since we are pulling from HF
        env.allowLocalModels = false;
        env.useBrowserCache = true;

        try {
            // Initialize text-generation pipeline
            this.generator = await pipeline('text-generation', this.modelId, {
                dtype: 'q4', // Use 4-bit quantization to reduce size (~475MB instead of 1.5GB)
                device: 'webgpu',
                progress_callback: (progressInfo: ProgressInfo) => this.updateLoadingProgress(progressInfo)
            });

            this.isModelLoaded.set(true);
            this.isModelLoading.set(false);
            this.loadingProgress.set(100);
            this.loadingText.set('Ready!');
            console.log('Model Loaded Successfully!');
        } catch (e) {
            console.error('Failed to load Transformers.js pipeline:', e);
            this.loadingText.set('Failed to load model.');
            this.isModelLoaded.set(false);
            this.isModelLoading.set(false);
        }
    }

    private updateLoadingProgress(progressInfo: ProgressInfo) {
        switch (progressInfo.status) {
            case 'initiate':
                this.loadingText.set(`Preparing ${this.formatFileName(progressInfo.file)}...`);
                break;
            case 'download':
                this.loadingText.set(`Downloading ${this.formatFileName(progressInfo.file)}...`);
                break;
            case 'progress_total': {
                const progress = Math.round(progressInfo.progress);
                this.loadingProgress.set(progress);
                this.loadingText.set(`Downloading model: ${progress}%`);
                break;
            }
            case 'done':
                this.loadingText.set(`Loading ${this.formatFileName(progressInfo.file)}...`);
                break;
            case 'ready':
                this.loadingProgress.set(100);
                this.loadingText.set('Starting the AI model...');
                break;
        }
    }

    private formatFileName(file: string) {
        return file.split('/').at(-1) ?? file;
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
        const messages = [
            {
                role: "system",
                content: `You are a pizza waiter. Convert user orders into JSON.
FORMAT:
Order Breakdown: Pizza: [Name] | Add: [Ingredients] | Remove: [Ingredients]
JSON:
{"action": "add_to_cart", "item": "[Pizza]", "quantity": [Number], "mods": ["+[Ingredient]", "-[Ingredient]"]}

--- MENU ---
- Pizzas: ${pizzaNames}
- Ingredients: ${ingredientNames}

--- MOD RULES ---
- "with", "add", "extra", "and", "plus" -> Prefix with '+'
- "without", "no", "remove", "less" -> Prefix with '-'
- CRITICAL: "mods" array MUST contain ALL items from "Add" (+) and "Remove" (-).

TS Interface:
interface Order {
  action: "add_to_cart";
  item: "${pizzaEnum.join('" | "')}";
  quantity: number;
  mods: string[]; // e.g. ["+Mushrooms", "-Ham"]
}`
            },
            // Few-shot examples in rigid breakdown format
            { role: "user", content: "One Salami" },
            {
                role: "assistant",
                content: `Order Breakdown: Pizza: Salami | Add: None | Remove: None.
JSON:
{"action": "add_to_cart", "item": "Salami", "quantity": 1, "mods": []}`
            },

            { role: "user", content: "three margheritas" },
            {
                role: "assistant",
                content: `Order Breakdown: Pizza: Margherita | Add: None | Remove: None.
JSON:
{"action": "add_to_cart", "item": "Margherita", "quantity": 3, "mods": []}`
            },

            { role: "user", content: "Salami and ham" },
            {
                role: "assistant",
                content: `Order Breakdown: Pizza: Salami | Add: Ham | Remove: None.
JSON:
{"action": "add_to_cart", "item": "Salami", "quantity": 1, "mods": ["+Ham"]}`
            },

            { role: "user", content: "One Hawaii without ham" },
            {
                role: "assistant",
                content: `Order Breakdown: Pizza: Hawaii | Add: None | Remove: Ham.
JSON:
{"action": "add_to_cart", "item": "Hawaii", "quantity": 1, "mods": ["-Ham"]}`
            },

            { role: "user", content: "I want a funghi with salami" },
            {
                role: "assistant",
                content: `Order Breakdown: Pizza: Funghi | Add: Salami | Remove: None.
JSON:
{"action": "add_to_cart", "item": "Funghi", "quantity": 1, "mods": ["+Salami"]}`
            },

            { role: "user", content: "One Salami without cheese" },
            {
                role: "assistant",
                content: `Order Breakdown: Pizza: Salami | Add: None | Remove: Cheese.
JSON:
{"action": "add_to_cart", "item": "Salami", "quantity": 1, "mods": ["-Cheese"]}`
            },

            { role: "user", content: "Five Hawaii with extra pineapple but no ham" },
            {
                role: "assistant",
                content: `Order Breakdown: Pizza: Hawaii | Add: Pineapple | Remove: Ham.
JSON:
{"action": "add_to_cart", "item": "Hawaii", "quantity": 5, "mods": ["+Pineapple", "-Ham"]}`
            },

            // The actual user task
            { role: "user", content: message }
        ];

        try {
            console.log("Granite 4.0 Messages:", JSON.stringify(messages));

            // Pass the array directly. Transformers.js v3 handles the chat template.
            const output = await this.generator(messages, {
                max_new_tokens: 512,
                do_sample: false, // Greedy
                return_full_text: false
            });

            console.log("Raw Granite 4.0 Output Object:", output);

            let responseText = "";

            if (Array.isArray(output) && output.length > 0) {
                const first = output[0];
                if (typeof first === 'object' && 'generated_text' in first) {
                    const gen = first.generated_text;
                    if (Array.isArray(gen)) {
                        // Extract logic for chat-based output
                        const lastMsg = gen[gen.length - 1];
                        if (lastMsg.role === 'assistant') {
                            responseText = lastMsg.content;
                        } else {
                            // Sometimes it returns the full array but we need to find the last assistant message
                            for (let i = gen.length - 1; i >= 0; i--) {
                                if (gen[i].role === 'assistant') {
                                    responseText = gen[i].content;
                                    break;
                                }
                            }
                        }
                    } else if (typeof gen === 'string') {
                        responseText = gen;
                    }
                }
            }

            console.log("Parsed AI Response Text:", responseText);

            // 3. Parse Output
            // Extract the JSON portion after "JSON:" or by regex
            let jsonString = "";
            const jsonStartIdx = responseText.lastIndexOf("JSON:");
            if (jsonStartIdx !== -1) {
                jsonString = responseText.substring(jsonStartIdx + 5).trim();
            } else {
                const jsonRegex = /\{.*?\}/s;
                const match = responseText.match(jsonRegex);
                if (match) jsonString = match[0];
            }

            if (jsonString) {
                try {
                    const rawJson = JSON.parse(jsonString);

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

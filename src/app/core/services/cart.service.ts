import { Injectable, computed, signal } from '@angular/core';
import { Pizza } from './menu.service';

export interface CartItem {
    id: string; // unique ID for the cart item
    pizza: Pizza;
    modifications: string[]; // e.g. ["+mushrooms", "-onions"]
    quantity: number;
    note?: string;
    totalPrice: number;
}

@Injectable({
    providedIn: 'root'
})
export class CartService {
    // Signal to hold the list of cart items
    readonly items = signal<CartItem[]>([]);

    // Computed signal for the total cart price
    readonly total = computed(() => {
        return this.items().reduce((acc, item) => acc + item.totalPrice, 0);
    });

    // Computed signal for the number of items
    readonly count = computed(() => {
        return this.items().reduce((acc, item) => acc + item.quantity, 0);
    });

    constructor() { }

    /**
     * Adds a pizza to the cart.
     * If an identical item (same pizza + same modifications) exists, increment quantity.
     */
    addToCart(pizza: Pizza, modifications: string[] = [], note?: string) {
        const currentItems = this.items();

        // Simple modification comparison (sorting ensures order doesn't matter)
        const sortedMods = [...modifications].sort().join(',');

        const existingItemIndex = currentItems.findIndex(item =>
            item.pizza.id === pizza.id &&
            [...item.modifications].sort().join(',') === sortedMods
        );

        if (existingItemIndex > -1) {
            // Update existing item
            this.items.update(items => {
                const newItems = [...items];
                const item = newItems[existingItemIndex];
                item.quantity += 1;
                item.totalPrice = this.calculateItemPrice(item);
                if (note) item.note = note; // Update note if provided
                return newItems;
            });
        } else {
            // Add new item
            const newItem: CartItem = {
                id: crypto.randomUUID(),
                pizza,
                modifications,
                quantity: 1,
                note,
                totalPrice: 0 // calculated below
            };
            newItem.totalPrice = this.calculateItemPrice(newItem);

            this.items.update(items => [...items, newItem]);
        }
    }

    removeFromCart(itemId: string) {
        this.items.update(items => items.filter(i => i.id !== itemId));
    }

    updateQuantity(itemId: string, quantity: number) {
        if (quantity <= 0) {
            this.removeFromCart(itemId);
            return;
        }

        this.items.update(items => {
            return items.map(item => {
                if (item.id === itemId) {
                    const updatedItem = { ...item, quantity };
                    updatedItem.totalPrice = this.calculateItemPrice(updatedItem);
                    return updatedItem;
                }
                return item;
            });
        });
    }

    updateNote(itemId: string, note: string) {
        this.items.update(items => {
            return items.map(item => {
                if (item.id === itemId) {
                    return { ...item, note };
                }
                return item;
            });
        });
    }

    private calculateItemPrice(item: CartItem): number {
        // Basic logic: base price + (maybe) modification costs.
        // For now, assuming modifications don't add cost or we'd need to look up ingredient prices.
        // Let's assume some basic cost logic or keeping it simple for now.
        return item.pizza.basePrice * item.quantity;
    }
}

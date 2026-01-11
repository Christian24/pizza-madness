import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CartService, CartItem } from '../../core/services/cart.service';

@Component({
  selector: 'app-cart-sidebar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="cart-container glass">
      <h2>Your Order</h2>
      
      <div class="cart-items">
        <div *ngIf="cartService.items().length === 0" class="empty-state">
          Cart is empty. Order some pizza! 🍕
        </div>

        <div *ngFor="let item of cartService.items()" class="cart-item">
          <div class="item-header">
            <span class="item-name">{{ item.quantity }}x {{ item.pizza.name }}</span>
            <span class="item-price">\${{ item.totalPrice | number:'1.2-2' }}</span>
          </div>
          
          <div *ngIf="item.modifications.length > 0" class="modifications">
            <span *ngFor="let mod of item.modifications" class="mod-tag" [class.added]="mod.startsWith('+')" [class.removed]="mod.startsWith('-')">
              {{ mod }}
            </span>
          </div>

          <div *ngIf="item.note" class="item-note">
            Note: {{ item.note }}
          </div>

          <div class="item-controls">
            <button (click)="decreaseQty(item)">-</button>
            <button (click)="increaseQty(item)">+</button>
            <button class="remove-btn" (click)="removeItem(item)">x</button>
          </div>
        </div>
      </div>

      <div class="cart-footer">
        <div class="total-row">
          <span>Total:</span>
          <span class="total-amount">\${{ cartService.total() | number:'1.2-2' }}</span>
        </div>
        <button class="checkout-btn" [disabled]="cartService.count() === 0">Checkout</button>
      </div>
    </div>
  `,
  styles: [`
    .cart-container {
      height: 100%;
      display: flex;
      flex-direction: column;
      padding: var(--spacing-md);
      border-radius: var(--border-radius);
      color: var(--color-text);
    }

    h2 {
      margin-bottom: var(--spacing-md);
      text-align: center;
      color: var(--color-accent);
    }

    .cart-items {
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: var(--spacing-sm);
    }

    .empty-state {
      text-align: center;
      color: var(--color-text-muted);
      margin-top: var(--spacing-lg);
    }

    .cart-item {
      background: rgba(255,255,255,0.05);
      border-radius: 8px;
      padding: var(--spacing-sm);
    }

    .item-header {
      display: flex;
      justify-content: space-between;
      font-weight: 600;
    }

    .modifications {
      font-size: 0.8rem;
      margin-top: 4px;
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .mod-tag {
      padding: 1px 4px;
      border-radius: 3px;
    }
    .mod-tag.added { color: #88ff88; }
    .mod-tag.removed { color: #ff8888; text-decoration: line-through; opacity: 0.7; }

    .item-note {
      font-size: 0.8rem;
      font-style: italic;
      color: var(--color-text-muted);
      margin-top: 4px;
    }

    .item-controls {
      display: flex;
      gap: 8px;
      margin-top: 8px;
      justify-content: flex-end;
    }

    .item-controls button {
      background: rgba(255,255,255,0.1);
      color: white;
      width: 24px;
      height: 24px;
      border-radius: 4px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    
    .item-controls .remove-btn {
      background: rgba(255, 100, 100, 0.2);
      color: #ffaaaa;
    }

    .cart-footer {
      margin-top: var(--spacing-md);
      padding-top: var(--spacing-md);
      border-top: 1px solid rgba(255,255,255,0.1);
    }

    .total-row {
      display: flex;
      justify-content: space-between;
      font-size: 1.2rem;
      font-weight: bold;
      margin-bottom: var(--spacing-md);
    }

    .total-amount {
      color: var(--color-secondary);
    }

    .checkout-btn {
      width: 100%;
      background: var(--color-secondary);
      color: black;
      font-weight: bold;
      padding: 12px;
      border-radius: 8px;
      font-size: 1rem;
    }
    
    .checkout-btn:disabled {
      background: #444;
      color: #888;
      cursor: not-allowed;
    }
  `]
})
export class CartSidebarComponent {
  cartService = inject(CartService);

  increaseQty(item: CartItem) {
    this.cartService.updateQuantity(item.id, item.quantity + 1);
  }

  decreaseQty(item: CartItem) {
    this.cartService.updateQuantity(item.id, item.quantity - 1);
  }

  removeItem(item: CartItem) {
    this.cartService.removeFromCart(item.id);
  }
}

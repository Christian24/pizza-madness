import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MenuService, Pizza } from '../../core/services/menu.service';
import { CartService } from '../../core/services/cart.service';

@Component({
  selector: 'app-menu-grid',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="menu-grid">
      <div *ngFor="let pizza of pizzas" class="pizza-card glass">
        <!-- Placeholder for image if we had real assets, using a colored block for now or text -->
        <div class="pizza-image-placeholder">🍕</div>
        <div class="pizza-details">
          <h3>{{ pizza.name }}</h3>
          <p class="description">{{ pizza.description }}</p>
          <div class="ingredients">
            <span *ngFor="let ing of pizza.ingredients" class="ingredient-tag">{{ ing }}</span>
          </div>
          <div class="actions">
            <span class="price">\${{ pizza.basePrice | number:'1.2-2' }}</span>
            <button (click)="addToCart(pizza)" class="add-btn">Add to Cart</button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .menu-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
      gap: var(--spacing-md);
      padding: var(--spacing-md);
    }
    
    .pizza-card {
      border-radius: var(--border-radius);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      height: 100%;
      background: rgba(30,30,30,0.4);
      transition: transform 0.2s;
    }

    .pizza-card:hover {
      transform: translateY(-4px);
      background: rgba(30,30,30,0.6);
    }

    .pizza-image-placeholder {
      height: 150px;
      background: linear-gradient(45deg, #2a2a2a, #333);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 4rem;
    }

    .pizza-details {
      padding: var(--spacing-md);
      flex: 1;
      display: flex;
      flex-direction: column;
    }

    h3 {
      color: var(--color-primary);
      margin-bottom: var(--spacing-sm);
    }

    .description {
      color: var(--color-text-muted);
      font-size: 0.9rem;
      margin-bottom: var(--spacing-md);
      flex-grow: 1;
    }

    .ingredients {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: var(--spacing-md);
    }

    .ingredient-tag {
      font-size: 0.75rem;
      background: rgba(255,255,255,0.1);
      padding: 2px 6px;
      border-radius: 4px;
      color: #ccc;
    }

    .actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: auto;
    }

    .price {
      font-weight: bold;
      font-size: 1.1rem;
      color: var(--color-accent);
    }

    .add-btn {
      background: var(--color-primary);
      color: white;
      padding: 8px 16px;
      border-radius: 20px;
      font-weight: 600;
    }
  `]
})
export class MenuGridComponent implements OnInit {
  pizzas: Pizza[] = [];

  private menuService = inject(MenuService);
  private cartService = inject(CartService);

  ngOnInit() {
    this.menuService.getPizzas().subscribe(data => {
      this.pizzas = data;
    });
  }

  addToCart(pizza: Pizza) {
    this.cartService.addToCart(pizza);
  }
}

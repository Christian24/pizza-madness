import { Injectable } from '@angular/core';
import { of } from 'rxjs';

export interface Ingredient {
  id: string;
  name: string;
  price: number;
}

export interface Pizza {
  id: string;
  name: string;
  basePrice: number;
  ingredients: string[]; // List of ingredient IDs
  image: string;
  description: string;
}

@Injectable({
  providedIn: 'root'
})
export class MenuService {

  private ingredients: Ingredient[] = [
    { id: 'cheese', name: 'Cheese', price: 1.5 },
    { id: 'tomato_sauce', name: 'Tomato Sauce', price: 1.0 },
    { id: 'salami', name: 'Salami', price: 2.0 },
    { id: 'mushrooms', name: 'Mushrooms', price: 1.5 },
    { id: 'onions', name: 'Onions', price: 1.0 },
    { id: 'peppers', name: 'Peppers', price: 1.5 },
    { id: 'ham', name: 'Ham', price: 2.0 },
    { id: 'pineapple', name: 'Pineapple', price: 1.5 },
    { id: 'basil', name: 'Basil', price: 1.0 },
    { id: 'olives', name: 'Olives', price: 1.5 }
  ];

  private pizzas: Pizza[] = [
    {
      id: 'margherita',
      name: 'Margherita',
      basePrice: 10.0,
      ingredients: ['tomato_sauce', 'cheese', 'basil'],
      image: 'assets/images/margherita.png', // Placeholder
      description: 'Classic tomato and cheese'
    },
    {
      id: 'salami',
      name: 'Salami',
      basePrice: 12.0,
      ingredients: ['tomato_sauce', 'cheese', 'salami'],
      image: 'assets/images/salami.png',
      description: 'Spicy salami delight'
    },
    {
      id: 'funghi',
      name: 'Funghi',
      basePrice: 11.5,
      ingredients: ['tomato_sauce', 'cheese', 'mushrooms'],
      image: 'assets/images/funghi.png',
      description: 'Mushroom magic'
    },
    {
      id: 'hawaii',
      name: 'Hawaii',
      basePrice: 12.5,
      ingredients: ['tomato_sauce', 'cheese', 'ham', 'pineapple'],
      image: 'assets/images/hawaii.png',
      description: 'Tropical goodness'
    }
  ];

  constructor() { }

  getPizzas() {
    return of(this.pizzas);
  }

  getIngredients() {
    return of(this.ingredients);
  }

  getPizzaById(id: string) {
    return this.pizzas.find(p => p.id === id);
  }
}

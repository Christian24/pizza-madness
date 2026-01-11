import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MenuGridComponent } from './components/menu-grid/menu-grid';
import { CartSidebarComponent } from './components/cart-sidebar/cart-sidebar';
import { AiChatComponent } from './components/ai-chat/ai-chat';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, MenuGridComponent, CartSidebarComponent, AiChatComponent],
  templateUrl: './app.html',
  styleUrls: ['./app.scss']
})
export class AppComponent {
  title = 'pizza-madness';
}

import { Component, inject, signal, ViewChild, ElementRef, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AiService } from '../../core/services/ai.service';
import { CartService } from '../../core/services/cart.service';

interface ChatMessage {
  sender: 'user' | 'ai';
  text: string;
}

@Component({
  selector: 'app-ai-chat',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="chat-wrapper glass">
      <div class="chat-header">
        <span>🤖 Pizza Butler</span>
      </div>
      
      <div class="messages-container" #scrollContainer>
        <div *ngFor="let msg of messages()" 
             class="message" 
             [class.user]="msg.sender === 'user'"
             [class.ai]="msg.sender === 'ai'">
          {{ msg.text }}
        </div>
        <div *ngIf="isProcessing()" class="typing-indicator">
          <span>.</span><span>.</span><span>.</span>
        </div>
      </div>

      <div class="input-area">
        <input 
          #chatInput
          type="text" 
          placeholder="I want a salami pizza..." 
          [(ngModel)]="userInput" 
          (keyup.enter)="sendMessage()"
          [disabled]="isProcessing()">
        <button (click)="sendMessage()" [disabled]="!userInput.trim() || isProcessing()">Send</button>
      </div>
    </div>
  `,
  styles: [`
    .chat-wrapper {
      display: flex;
      flex-direction: column;
      height: 300px;
      border-radius: var(--border-radius);
      overflow: hidden;
      margin-top: var(--spacing-md);
    }
    /* ... existing styles ... */
    .chat-header {
      padding: var(--spacing-sm) var(--spacing-md);
      background: rgba(0,0,0,0.2);
      font-weight: bold;
      color: var(--color-primary);
    }

    .messages-container {
      flex: 1;
      overflow-y: auto;
      padding: var(--spacing-md);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .message {
      padding: 8px 12px;
      border-radius: 12px;
      max-width: 80%;
      font-size: 0.9rem;
      line-height: 1.4;
    }

    .message.user {
      align-self: flex-end;
      background: var(--color-primary);
      color: white;
      border-bottom-right-radius: 2px;
    }

    .message.ai {
      align-self: flex-start;
      background: rgba(255,255,255,0.1);
      color: var(--color-text);
      border-bottom-left-radius: 2px;
    }

    .input-area {
      display: flex;
      padding: var(--spacing-sm);
      gap: 8px;
      background: rgba(0,0,0,0.2);
    }

    input {
      flex: 1;
      background: rgba(255,255,255,0.05);
      border: 1px solid rgba(255,255,255,0.1);
      padding: 8px 12px;
      border-radius: 20px;
      color: white;
      outline: none;
    }

    input:focus {
      border-color: var(--color-primary);
    }

    button {
      background: var(--color-secondary);
      color: black;
      padding: 0 16px;
      border-radius: 20px;
      font-weight: 600;
    }
    
    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    
    .typing-indicator {
      color: var(--color-text-muted);
      font-size: 1.5rem;
      padding-left: 8px;
    }
  `]
})
export class AiChatComponent {
  @ViewChild('scrollContainer') private scrollContainer!: ElementRef;

  userInput = '';
  isProcessing = signal(false);
  messages = signal<ChatMessage[]>([
    { sender: 'ai', text: 'Hello! I am your AI Pizza Butler. Tell me what you crave!' }
  ]);

  private aiService = inject(AiService);

  constructor() {
    effect(() => {
      // Track messages dependency
      this.messages();
      // Scroll to bottom after render
      setTimeout(() => this.scrollToBottom(), 100);
    });
  }

  scrollToBottom() {
    try {
      this.scrollContainer.nativeElement.scrollTop = this.scrollContainer.nativeElement.scrollHeight;
    } catch (err) { }
  }

  async sendMessage() {
    if (!this.userInput.trim()) return;

    const text = this.userInput;
    this.userInput = '';

    this.messages.update(msgs => [...msgs, { sender: 'user', text }]);
    this.isProcessing.set(true);

    try {
      const response = await this.aiService.chat(text);
      this.messages.update(msgs => [...msgs, { sender: 'ai', text: response }]);
    } catch (e) {
      this.messages.update(msgs => [...msgs, { sender: 'ai', text: 'Sorry, my brain froze. 🥶' }]);
    } finally {
      this.isProcessing.set(false);
    }
  }
}

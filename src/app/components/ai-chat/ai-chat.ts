import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewChild,
  computed,
  effect,
  inject,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AiService } from '../../core/services/ai.service';
import {
  VoiceTranscriptionService,
  type VoiceLanguage
} from '../../core/services/voice-transcription.service';

interface ChatMessage {
  sender: 'user' | 'ai';
  text: string;
}

@Component({
  selector: 'app-ai-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <div class="chat-wrapper glass">
      <div class="chat-header">
        <span>🤖 Pizza Butler</span>
        <div class="voice-language-selector" role="group" aria-label="Voice input language">
          <button
            class="voice-language-button"
            type="button"
            [attr.aria-pressed]="voiceLanguage() === 'de'"
            [disabled]="isVoiceBusy()"
            (click)="selectVoiceLanguage('de')">
            Deutsch
          </button>
          <button
            class="voice-language-button"
            type="button"
            [attr.aria-pressed]="voiceLanguage() === 'en'"
            [disabled]="isVoiceBusy()"
            (click)="selectVoiceLanguage('en')">
            English
          </button>
        </div>
      </div>

      @if (isModelLoading()) {
        <section class="model-loading" aria-labelledby="model-loading-status">
          <div class="model-loading__header">
            <span id="model-loading-status" aria-live="polite">{{ modelLoadingText() }}</span>
            <span aria-hidden="true">{{ modelLoadingProgress() }}%</span>
          </div>
          <progress
            class="model-loading__progress"
            [value]="modelLoadingProgress()"
            max="100"
            aria-label="AI model download progress">
            {{ modelLoadingProgress() }}%
          </progress>
        </section>
      } @else if (!isModelLoaded()) {
        <p class="model-load-error" role="alert">The AI model could not be loaded. Please refresh and try again.</p>
      }
      
      <div class="messages-container" #scrollContainer>
        @for (msg of messages(); track $index) {
          <div
            class="message"
            [class.user]="msg.sender === 'user'"
            [class.ai]="msg.sender === 'ai'">
            {{ msg.text }}
          </div>
        }
        @if (isProcessing()) {
          <div class="typing-indicator">
          <span>.</span><span>.</span><span>.</span>
          </div>
        }
      </div>

      @if (isVoiceModelLoading()) {
        <section class="voice-status" aria-labelledby="voice-loading-status">
          <div class="voice-status__header">
            <span id="voice-loading-status" aria-live="polite">{{ voiceStatusText() }}</span>
            <span aria-hidden="true">{{ voiceLoadingProgress() }}%</span>
          </div>
          <progress
            class="voice-status__progress"
            [value]="voiceLoadingProgress()"
            max="100"
            aria-label="Voice model download progress">
            {{ voiceLoadingProgress() }}%
          </progress>
        </section>
      } @else if (isVoiceRecording() || isVoiceTranscribing()) {
        <p class="voice-status" role="status" aria-live="polite">{{ voiceStatusText() }}</p>
      }

      @if (voiceError()) {
        <p class="voice-error" role="alert">{{ voiceError() }}</p>
      }

      <div class="input-area">
        <input 
          type="text" 
          placeholder="I want a salami pizza..." 
          aria-label="Pizza order"
          [(ngModel)]="userInput" 
          (keyup.enter)="sendMessage()"
          [disabled]="isProcessing() || !isModelLoaded()">
        <button
          class="voice-button"
          type="button"
          [attr.aria-pressed]="isVoiceRecording()"
          [attr.aria-label]="voiceButtonLabel()"
          (click)="toggleVoiceInput()"
          [disabled]="isModelLoading() || isVoiceModelLoading() || isVoiceTranscribing()">
          <span aria-hidden="true">🎙️</span>
          <span>{{ voiceButtonLabel() }}</span>
        </button>
        <button type="button" (click)="sendMessage()" [disabled]="!userInput.trim() || isProcessing() || !isModelLoaded()">Send</button>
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
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--spacing-sm);
      padding: var(--spacing-sm) var(--spacing-md);
      background: rgba(0,0,0,0.2);
      font-weight: bold;
      color: var(--color-primary);
    }

    .voice-language-selector {
      display: inline-flex;
      gap: 4px;
    }

    .voice-language-button {
      border: 1px solid rgba(255, 255, 255, 0.28);
      border-radius: 999px;
      background: transparent;
      color: var(--color-text);
      padding: 4px 8px;
      font-size: 0.75rem;
      font-weight: 600;
    }

    .voice-language-button[aria-pressed='true'] {
      border-color: var(--color-secondary);
      background: var(--color-secondary);
      color: #121212;
    }

    .model-loading,
    .model-load-error {
      margin: var(--spacing-sm) var(--spacing-md) 0;
      padding: var(--spacing-sm) var(--spacing-md);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: calc(var(--border-radius) / 2);
      background: rgba(255, 255, 255, 0.06);
      color: var(--color-text);
    }

    .model-loading__header {
      display: flex;
      justify-content: space-between;
      gap: var(--spacing-sm);
      font-size: 0.875rem;
    }

    .model-loading__progress {
      width: 100%;
      height: 0.5rem;
      margin-top: var(--spacing-sm);
      accent-color: var(--color-primary);
    }

    .model-load-error {
      color: #fecaca;
    }

    .voice-status,
    .voice-error {
      margin: var(--spacing-sm) var(--spacing-md) 0;
      padding: var(--spacing-sm) var(--spacing-md);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: calc(var(--border-radius) / 2);
      background: rgba(255, 255, 255, 0.06);
      color: var(--color-text);
      font-size: 0.875rem;
    }

    .voice-status__header {
      display: flex;
      justify-content: space-between;
      gap: var(--spacing-sm);
    }

    .voice-status__progress {
      width: 100%;
      height: 0.5rem;
      margin-top: var(--spacing-sm);
      accent-color: var(--color-secondary);
    }

    .voice-error {
      color: #fecaca;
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

    .voice-button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      background: var(--color-accent);
      color: #1a1a1a;
    }

    .voice-button[aria-pressed='true'] {
      background: var(--color-primary);
      color: var(--color-text);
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
  private voiceTranscriptionService = inject(VoiceTranscriptionService);
  readonly isModelLoaded = this.aiService.isModelLoaded;
  readonly isModelLoading = this.aiService.isModelLoading;
  readonly modelLoadingProgress = this.aiService.loadingProgress;
  readonly modelLoadingText = this.aiService.loadingText;
  readonly isVoiceModelLoading = this.voiceTranscriptionService.isModelLoading;
  readonly isVoiceBusy = this.voiceTranscriptionService.isBusy;
  readonly isVoiceRecording = this.voiceTranscriptionService.isRecording;
  readonly isVoiceTranscribing = this.voiceTranscriptionService.isTranscribing;
  readonly voiceLoadingProgress = this.voiceTranscriptionService.loadingProgress;
  readonly voiceStatusText = this.voiceTranscriptionService.statusText;
  readonly voiceError = this.voiceTranscriptionService.errorMessage;
  readonly voiceLanguage = this.voiceTranscriptionService.language;
  readonly voiceButtonLabel = computed(() => {
    if (this.isVoiceModelLoading()) {
      return 'Loading voice input';
    }

    if (this.isVoiceTranscribing()) {
      return 'Transcribing order';
    }

    return this.isVoiceRecording() ? 'Stop recording' : 'Start voice input';
  });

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

  async toggleVoiceInput(): Promise<void> {
    try {
      if (this.isVoiceRecording()) {
        const transcript = await this.voiceTranscriptionService.stopRecording();

        if (transcript) {
          this.userInput = [this.userInput, transcript].filter(Boolean).join(' ');
        }

        return;
      }

      await this.voiceTranscriptionService.startRecording();
    } catch {
      // The voice service exposes a user-facing error state for the template.
    }
  }

  async selectVoiceLanguage(language: VoiceLanguage): Promise<void> {
    try {
      await this.voiceTranscriptionService.setLanguage(language);
    } catch {
      // The voice service exposes a user-facing error state for the template.
    }
  }
}

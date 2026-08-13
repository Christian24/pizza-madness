import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { AiChatComponent } from './ai-chat';
import { AiService } from '../../core/services/ai.service';
import { VoiceTranscriptionService } from '../../core/services/voice-transcription.service';

describe('AiChatComponent', () => {
  let component: AiChatComponent;
  let fixture: ComponentFixture<AiChatComponent>;
  const aiService = {
    isModelLoaded: signal(false),
    isModelLoading: signal(true),
    loadingProgress: signal(42),
    loadingText: signal('Downloading model: 42%'),
    chat: async () => ''
  };
  const voiceTranscriptionService = {
    language: signal<'de' | 'en'>('de'),
    isModelLoading: signal(false),
    isModelLoaded: signal(false),
    isRecording: signal(false),
    isTranscribing: signal(false),
    isBusy: signal(false),
    loadingProgress: signal(0),
    statusText: signal(''),
    errorMessage: signal<string | null>(null),
    startRecording: async () => {
      voiceTranscriptionService.isRecording.set(true);
    },
    stopRecording: async () => {
      voiceTranscriptionService.isRecording.set(false);
      return 'eine Margherita';
    },
    setLanguage: async (language: 'de' | 'en') => {
      voiceTranscriptionService.language.set(language);
    }
  };

  beforeEach(async () => {
    aiService.isModelLoaded.set(true);
    aiService.isModelLoading.set(false);
    aiService.loadingProgress.set(100);
    aiService.loadingText.set('Ready!');
    voiceTranscriptionService.language.set('de');
    voiceTranscriptionService.isModelLoading.set(false);
    voiceTranscriptionService.isModelLoaded.set(false);
    voiceTranscriptionService.isRecording.set(false);
    voiceTranscriptionService.isTranscribing.set(false);
    voiceTranscriptionService.loadingProgress.set(0);
    voiceTranscriptionService.statusText.set('');
    voiceTranscriptionService.errorMessage.set(null);

    await TestBed.configureTestingModule({
      imports: [AiChatComponent],
      providers: [
        { provide: AiService, useValue: aiService },
        { provide: VoiceTranscriptionService, useValue: voiceTranscriptionService }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AiChatComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows model loading progress', () => {
    aiService.isModelLoaded.set(false);
    aiService.isModelLoading.set(true);
    aiService.loadingProgress.set(42);
    aiService.loadingText.set('Downloading model: 42%');
    fixture.detectChanges();

    const progress = fixture.nativeElement.querySelector('progress') as HTMLProgressElement;

    expect(progress.value).toBe(42);
    expect(fixture.nativeElement.textContent).toContain('Downloading model: 42%');
  });

  it('starts voice input when requested', async () => {
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    const voiceButton = Array.from(buttons).find((button) => button.textContent?.includes('Start voice input'));

    expect(voiceButton).toBeDefined();
    voiceButton?.click();
    await fixture.whenStable();

    expect(voiceTranscriptionService.isRecording()).toBe(true);
  });

  it('switches the voice model language', async () => {
    fixture.detectChanges();

    const buttons = fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    const englishButton = Array.from(buttons).find((button) => button.textContent?.includes('English'));

    expect(englishButton).toBeDefined();
    englishButton?.click();
    await fixture.whenStable();

    expect(voiceTranscriptionService.language()).toBe('en');
    expect(englishButton?.getAttribute('aria-pressed')).toBe('true');
  });
});

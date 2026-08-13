import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app';
import { AiService } from './core/services/ai.service';

describe('AppComponent', () => {
  const aiService = {
    isModelLoaded: signal(true),
    isModelLoading: signal(false),
    loadingProgress: signal(100),
    loadingText: signal('Ready!'),
    chat: async () => ''
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [{ provide: AiService, useValue: aiService }]
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the title', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Pizza Madness');
  });
});

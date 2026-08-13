import { Injectable, computed, signal } from '@angular/core';
import {
  env,
  pipeline,
  type AutomaticSpeechRecognitionPipeline,
  type DeviceType,
  type ProgressInfo
} from '@huggingface/transformers';

const SAMPLE_RATE = 16_000;

export type VoiceLanguage = 'de' | 'en';

interface VoiceModelConfig {
  id: string;
  label: string;
  dtype: 'fp32' | 'q4';
}

const VOICE_MODELS: Record<VoiceLanguage, VoiceModelConfig> = {
  de: {
    id: 'primeline/whisper-tiny-german-1224',
    label: 'German Whisper Tiny',
    // This checkpoint publishes full-precision ONNX files only, so `q4` is unavailable.
    dtype: 'fp32'
  },
  en: {
    id: 'onnx-community/whisper-tiny.en',
    label: 'English Whisper Tiny',
    dtype: 'q4'
  }
};

@Injectable({
  providedIn: 'root'
})
export class VoiceTranscriptionService {
  readonly language = signal<VoiceLanguage>('de');
  readonly isModelLoading = signal(false);
  readonly isModelLoaded = signal(false);
  readonly isRecording = signal(false);
  readonly isTranscribing = signal(false);
  readonly loadingProgress = signal(0);
  readonly statusText = signal('');
  readonly errorMessage = signal<string | null>(null);
  readonly isBusy = computed(
    () => this.isModelLoading() || this.isRecording() || this.isTranscribing()
  );

  private transcriber: AutomaticSpeechRecognitionPipeline | null = null;
  private transcriberLoadPromise: Promise<void> | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private recordedChunks: Blob[] = [];

  async setLanguage(language: VoiceLanguage): Promise<void> {
    if (language === this.language() || this.isBusy()) {
      return;
    }

    const model = this.getVoiceModel(language);

    this.isModelLoading.set(true);
    this.isModelLoaded.set(false);
    this.loadingProgress.set(0);
    this.errorMessage.set(null);
    this.statusText.set(`Switching to ${model.label}…`);

    try {
      await this.disposeTranscriber();
      this.language.set(language);
      this.statusText.set(`${model.label} selected. Start voice input to load it.`);
    } catch (error) {
      this.setError(error);
      throw error;
    } finally {
      this.isModelLoading.set(false);
    }
  }

  async startRecording(): Promise<void> {
    if (this.isBusy()) {
      return;
    }

    this.errorMessage.set(null);

    try {
      await this.loadTranscriber();
      const stream = await this.requestMicrophone();
      const recorder = this.createMediaRecorder(stream);

      this.mediaStream = stream;
      this.mediaRecorder = recorder;
      this.recordedChunks = [];

      recorder.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) {
          this.recordedChunks.push(event.data);
        }
      });

      recorder.start();
      this.isRecording.set(true);
      this.statusText.set('Listening… Tap Stop when you are finished.');
    } catch (error) {
      this.releaseMicrophone();
      this.setError(error);
      throw error;
    }
  }

  async stopRecording(): Promise<string> {
    const recorder = this.mediaRecorder;

    if (!recorder || recorder.state === 'inactive') {
      return '';
    }

    this.isRecording.set(false);
    this.isTranscribing.set(true);
    this.statusText.set('Transcribing your order…');

    try {
      const recording = await this.stopMediaRecorder(recorder);
      const audio = await this.toWhisperAudio(recording);
      const result = await this.transcribeAudio(audio);
      const transcript = result.text.trim();

      if (!transcript) {
        throw new Error('No speech was detected. Please try again.');
      }

      this.statusText.set('Voice input is ready.');
      return transcript;
    } catch (error) {
      this.setError(error);
      return '';
    } finally {
      this.isTranscribing.set(false);
      this.mediaRecorder = null;
      this.recordedChunks = [];
      this.releaseMicrophone();
    }
  }

  private async loadTranscriber(): Promise<void> {
    if (this.transcriber) {
      return;
    }

    if (this.transcriberLoadPromise) {
      return this.transcriberLoadPromise;
    }

    this.transcriberLoadPromise = this.initializeTranscriber();

    try {
      await this.transcriberLoadPromise;
    } finally {
      this.transcriberLoadPromise = null;
    }
  }

  private async initializeTranscriber(): Promise<void> {
    const model = this.getVoiceModel();

    this.isModelLoading.set(true);
    this.loadingProgress.set(0);
    this.statusText.set(`Preparing ${model.label}…`);

    env.allowLocalModels = false;
    env.useBrowserCache = true;

    try {
      this.transcriber = await pipeline('automatic-speech-recognition', model.id, {
        device: this.getPreferredDevice(),
        dtype: model.dtype,
        progress_callback: (progressInfo: ProgressInfo) => this.updateLoadingProgress(progressInfo)
      });
      this.isModelLoaded.set(true);
      this.loadingProgress.set(100);
      this.statusText.set('Voice input is ready.');
    } catch (error) {
      this.setError(error);
      throw error;
    } finally {
      this.isModelLoading.set(false);
    }
  }

  private async requestMicrophone(): Promise<MediaStream> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Your browser does not support microphone input.');
    }

    if (typeof MediaRecorder === 'undefined') {
      throw new Error('Your browser does not support microphone recording.');
    }

    return navigator.mediaDevices.getUserMedia({
      audio: {
        autoGainControl: true,
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true
      }
    });
  }

  private createMediaRecorder(stream: MediaStream): MediaRecorder {
    const mimeType = this.getSupportedAudioMimeType();

    return mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  }

  private async transcribeAudio(audio: Float32Array): Promise<{ text: string }> {
    if (this.language() === 'de') {
      return this.transcriber!(audio, {
        language: 'german',
        task: 'transcribe'
      });
    }

    return this.transcriber!(audio);
  }

  private getVoiceModel(language = this.language()): VoiceModelConfig {
    return VOICE_MODELS[language];
  }

  private async disposeTranscriber(): Promise<void> {
    const transcriber = this.transcriber;

    this.transcriber = null;

    if (transcriber) {
      await transcriber.dispose();
    }
  }

  private getSupportedAudioMimeType(): string | undefined {
    const supportedTypes = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];

    return supportedTypes.find((type) => MediaRecorder.isTypeSupported(type));
  }

  private stopMediaRecorder(recorder: MediaRecorder): Promise<Blob> {
    return new Promise((resolve, reject) => {
      recorder.addEventListener(
        'stop',
        () => resolve(new Blob(this.recordedChunks, { type: recorder.mimeType })),
        { once: true }
      );
      recorder.addEventListener(
        'error',
        () => reject(new Error('The microphone recording could not be completed.')),
        { once: true }
      );
      recorder.stop();
    });
  }

  private async toWhisperAudio(recording: Blob): Promise<Float32Array> {
    if (typeof AudioContext === 'undefined' || typeof OfflineAudioContext === 'undefined') {
      throw new Error('Your browser does not support local audio processing.');
    }

    const context = new AudioContext();

    try {
      const buffer = await context.decodeAudioData(await recording.arrayBuffer());
      const frameCount = Math.max(1, Math.ceil(buffer.duration * SAMPLE_RATE));
      const offlineContext = new OfflineAudioContext(1, frameCount, SAMPLE_RATE);
      const source = offlineContext.createBufferSource();

      source.buffer = buffer;
      source.connect(offlineContext.destination);
      source.start();

      const renderedBuffer = await offlineContext.startRendering();
      return renderedBuffer.getChannelData(0).slice();
    } finally {
      await context.close();
    }
  }

  private getPreferredDevice(): DeviceType {
    return typeof navigator !== 'undefined' && 'gpu' in navigator ? 'webgpu' : 'wasm';
  }

  private updateLoadingProgress(progressInfo: ProgressInfo): void {
    switch (progressInfo.status) {
      case 'initiate':
        this.statusText.set(`Preparing ${this.formatFileName(progressInfo.file)}…`);
        break;
      case 'download':
        this.statusText.set(`Downloading ${this.formatFileName(progressInfo.file)}…`);
        break;
      case 'progress_total': {
        const progress = Math.round(progressInfo.progress);
        this.loadingProgress.set(progress);
        this.statusText.set(`Downloading voice input: ${progress}%`);
        break;
      }
      case 'done':
        this.statusText.set(`Loading ${this.formatFileName(progressInfo.file)}…`);
        break;
      case 'ready':
        this.loadingProgress.set(100);
        this.statusText.set('Starting local voice input…');
        break;
    }
  }

  private releaseMicrophone(): void {
    this.mediaStream?.getTracks().forEach((track) => track.stop());
    this.mediaStream = null;
  }

  private setError(error: unknown): void {
    const message = error instanceof Error ? error.message : 'Voice input is unavailable. Please try again.';

    this.errorMessage.set(message);
    this.statusText.set('Voice input is unavailable.');
  }

  private formatFileName(file: string): string {
    return file.split('/').at(-1) ?? file;
  }
}

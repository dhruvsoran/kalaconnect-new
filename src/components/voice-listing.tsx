'use client';

import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Loader2, Upload, RotateCcw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import type { CraftDetails } from '@/lib/craft';

export type VoiceListingResult = {
  nameEn: string;
  nameHi: string;
  descriptionEn: string;
  descriptionHi: string;
  category: string;
  craft: CraftDetails;
  price: number;
  transcript: string;
};

const MAX_SECONDS = 60;
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return options.find((t) => MediaRecorder.isTypeSupported(t)) || '';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Could not read the recording.'));
    r.readAsDataURL(blob);
  });
}

/**
 * "Bolkar listing banaiye": the artisan speaks about the piece (any language),
 * and the AI fills the form in Hindi and English. Nothing is saved until the
 * artisan reviews the form and presses Save.
 */
export function VoiceListing({ image, onResult }: { image: string | null; onResult: (r: VoiceListingResult) => void }) {
  const { toast } = useToast();
  const [state, setState] = useState<'idle' | 'recording' | 'ready' | 'sending'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const blobRef = useRef<Blob | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (audioUrl) URL.revokeObjectURL(audioUrl);
  }, [audioUrl]);

  const setBlob = (blob: Blob) => {
    blobRef.current = blob;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(URL.createObjectURL(blob));
    setState('ready');
  };

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast({ variant: 'destructive', title: 'Recording not supported', description: 'Upload a voice note instead (for example from WhatsApp).' });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const rec = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 32000 } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) clearInterval(timerRef.current);
        setBlob(new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' }));
      };
      recorderRef.current = rec;
      rec.start();
      setSeconds(0);
      setState('recording');
      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= MAX_SECONDS) rec.state === 'recording' && rec.stop();
          return s + 1;
        });
      }, 1000);
    } catch {
      toast({ variant: 'destructive', title: 'Microphone blocked', description: 'Allow microphone access in your browser, or upload a voice note.' });
    }
  };

  const stop = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const onUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(opus|ogg|m4a|mp3|wav|aac|webm)$/i.test(file.name)) {
      toast({ variant: 'destructive', title: 'Not an audio file' });
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast({ variant: 'destructive', title: 'Voice note too long', description: 'Keep it under about 1 minute.' });
      return;
    }
    // WhatsApp voice notes (.opus) often come without a MIME type
    const type = file.type || (/\.opus$/i.test(file.name) ? 'audio/ogg' : 'audio/mpeg');
    setBlob(file.type ? file : new Blob([file], { type }));
  };

  const send = async () => {
    if (!blobRef.current) return;
    setState('sending');
    try {
      const audio = await blobToDataUrl(blobRef.current);
      const token = localStorage.getItem('token');
      const res = await fetch('/api/ai/voice-listing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ audio, image: image && image.startsWith('data:') ? image : undefined }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) throw new Error(json.error || 'Could not create the listing.');
      setTranscript(json.data.transcript || '');
      onResult(json.data as VoiceListingResult);
      toast({ title: 'Listing filled in ✨', description: 'Check every field, then press Save.' });
      setState('ready');
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Voice listing failed', description: e?.message });
      setState('ready');
    }
  };

  const reset = () => {
    blobRef.current = null;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setTranscript('');
    setState('idle');
  };

  return (
    <Card className="md:col-span-2 border-primary/30 bg-primary/[0.03]">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg"><Mic className="h-5 w-5 text-primary" /> बोलकर लिस्टिंग बनाइए · List by voice</CardTitle>
        <CardDescription>
          Upload the photo, then speak for up to a minute about the piece in Hindi, English or your own language: what it is, how you made it, materials, size and price. We&apos;ll fill the form in Hindi and English for you to check.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {state === 'recording' ? (
            <Button type="button" variant="destructive" onClick={stop} aria-live="polite">
              <Square className="h-4 w-4 mr-2" /> Stop ({MAX_SECONDS - seconds}s left)
            </Button>
          ) : (
            <Button type="button" onClick={start} disabled={state === 'sending'}>
              <Mic className="h-4 w-4 mr-2" /> {audioUrl ? 'Record again' : 'Start recording'}
            </Button>
          )}
          <label className="inline-flex">
            <input type="file" accept="audio/*,.opus,.ogg,.m4a" className="sr-only" onChange={onUpload} disabled={state === 'recording' || state === 'sending'} />
            <span className="inline-flex items-center rounded-md border px-3 h-10 text-sm cursor-pointer hover:bg-muted">
              <Upload className="h-4 w-4 mr-2" /> Upload voice note
            </span>
          </label>
          {audioUrl && state !== 'recording' && (
            <>
              <Button type="button" variant="secondary" onClick={send} disabled={state === 'sending'}>
                {state === 'sending' ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />}
                {state === 'sending' ? 'Listening…' : 'Fill the form'}
              </Button>
              <Button type="button" variant="ghost" size="icon" onClick={reset} aria-label="Discard recording" disabled={state === 'sending'}>
                <RotateCcw className="h-4 w-4" />
              </Button>
            </>
          )}
          {state === 'recording' && <span className="flex items-center gap-2 text-sm text-destructive"><span className="h-2.5 w-2.5 rounded-full bg-destructive animate-pulse" /> Recording…</span>}
        </div>
        {audioUrl && state !== 'recording' && <audio src={audioUrl} controls className="w-full max-w-md h-10" />}
        {!image && <p className="text-xs text-muted-foreground">Tip: add the product photo first — the AI uses it too.</p>}
        {transcript && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">What we heard</summary>
            <p className="mt-2 whitespace-pre-line rounded-lg bg-muted/60 p-3">{transcript}</p>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

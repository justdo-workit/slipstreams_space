'use client';

import { useEffect, useRef, useState } from 'react';

interface HlsPlayerProps {
    /** The proxied m3u8 URL (already routed through Cloudflare Worker) */
    src: string;
}

export function HlsPlayer({ src }: HlsPlayerProps) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [status, setStatus] = useState<'loading' | 'playing' | 'error'>('loading');
    const [errorMsg, setErrorMsg] = useState('');

    useEffect(() => {
        if (!videoRef.current) return;
        const video = videoRef.current;
        let hls: unknown;

        setStatus('loading');
        setErrorMsg('');

        async function init() {
            // Safari / iOS: native HLS support via <video src>
            if (video.canPlayType('application/vnd.apple.mpegurl')) {
                video.src = src;
                video.addEventListener('loadedmetadata', () => setStatus('playing'));
                video.addEventListener('error', () => {
                    setStatus('error');
                    setErrorMsg('Native HLS playback failed.');
                });
                video.play().catch(() => {
                    // autoplay blocked — user must tap play
                    setStatus('playing');
                });
                return;
            }

            // All other browsers: use hls.js
            const { default: Hls } = await import('hls.js');

            if (!Hls.isSupported()) {
                setStatus('error');
                setErrorMsg('Your browser does not support HLS playback.');
                return;
            }

            const hlsInstance = new Hls({
                xhrSetup: (xhr: XMLHttpRequest) => {
                    xhr.withCredentials = false;
                },
            });

            (hls as unknown) = hlsInstance;

            hlsInstance.loadSource(src);
            hlsInstance.attachMedia(video);

            hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
                setStatus('playing');
                video.play().catch(() => {
                    // autoplay blocked
                });
            });

            hlsInstance.on(Hls.Events.ERROR, (_: unknown, data: { fatal: boolean; type: string }) => {
                if (data.fatal) {
                    setStatus('error');
                    setErrorMsg(`Stream error (${data.type}). The stream may be offline.`);
                    hlsInstance.destroy();
                }
            });
        }

        init();

        return () => {
            if (hls && typeof (hls as { destroy: () => void }).destroy === 'function') {
                (hls as { destroy: () => void }).destroy();
            }
        };
    }, [src]);

    return (
        <div className="relative w-full h-full bg-black">
            {/* Loading overlay */}
            {status === 'loading' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 z-10">
                    <div className="w-10 h-10 border-4 border-[hsl(var(--brand-red))]/30 border-t-[hsl(var(--brand-red))] rounded-full animate-spin" />
                    <span className="text-sm text-foreground-muted">Connecting to stream…</span>
                </div>
            )}

            {/* Error overlay */}
            {status === 'error' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 z-10 p-4 text-center">
                    <svg className="w-10 h-10 text-[hsl(var(--brand-red))]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                            d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                    </svg>
                    <p className="text-sm text-foreground-muted">{errorMsg || 'Stream unavailable.'}</p>
                </div>
            )}

            <video
                ref={videoRef}
                className="w-full h-full"
                controls
                playsInline
                autoPlay
                muted
                style={{ display: status === 'error' ? 'none' : 'block' }}
            />
        </div>
    );
}

/* global globalThis */
import React, {useEffect, useRef} from 'react';
import {StyleSheet, View} from 'react-native';
import {KeplerVideoSurfaceView, VideoPlayer} from '@amazon-devices/react-native-w3cmedia';
import {HlsJsPlayer} from '../hlsjsplayer/HlsJsPlayer';
import Document from '../hlsjsplayer/polyfills/DocumentPolyfill';
import Element from '../hlsjsplayer/polyfills/ElementPolyfill';
import TextDecoderPolyfill from '../hlsjsplayer/polyfills/TextDecoderPolyfill';
import W3CMediaPolyfill from '../hlsjsplayer/polyfills/W3CMediaPolyfill';
import MiscPolyfill from '../hlsjsplayer/polyfills/MiscPolyfill';

let polyfills = false;
function instalarPolyfills() {
  if (polyfills) return;
  // O hls.js chama clearTimeout/clearInterval com -1 ou null (o navegador
  // ignora); o Vega lança "invalid handle" e derruba o player. Aqui ignora também.
  const g = globalThis as unknown as Record<string, (h: unknown) => void>;
  for (const nome of ['clearTimeout', 'clearInterval']) {
    const original = g[nome];
    g[nome] = (h: unknown) => {
      if (h === null || h === undefined || h === -1) return;
      try {
        original(h);
      } catch {
        // handle já vencido ou inválido: nada a limpar
      }
    };
  }
  Document.install();
  Element.install();
  TextDecoderPolyfill.install();
  W3CMediaPolyfill.install();
  MiscPolyfill.install();
  polyfills = true;
}

/** HLS passa pelo hls.js da Amazon (MSE); MP4/MKV/TS direto, pelo modo de URL. */
const ehHls = (url: string) => /\.m3u8(\?|$)|\/hls\/|format=m3u8|\.isml?\/\.m3u8/i.test(url);

interface Props {
  url: string | null;
  aoTocar?: () => void;
  aoErro?: (motivo: string) => void;
  /** Mudar este número reabre a mesma url (canal que caiu depois de tocar). */
  recarga?: number;
}

/**
 * O vídeo em tela cheia. Um VideoPlayer só, reaproveitado a cada troca de
 * canal: troca a fonte sem recriar a superfície (como o ExoPlayer do TV Box).
 */
export const Player = ({url, aoTocar, aoErro, recarga = 0}: Props) => {
  const video = useRef<VideoPlayer | null>(null);
  const hls = useRef<HlsJsPlayer | null>(null);
  const superficie = useRef<string | null>(null);
  const pronto = useRef<Promise<void> | null>(null);
  const chamadas = useRef({aoTocar, aoErro});
  chamadas.current = {aoTocar, aoErro};

  useEffect(() => {
    instalarPolyfills();
    const v = new VideoPlayer();
    video.current = v;
    pronto.current = v.initialize().then(() => {
      v.autoplay = true;
      v.addEventListener('playing', () => {
        console.log('[saimo-player] tocando');
        chamadas.current.aoTocar?.();
      });
      v.addEventListener('error', () => {
        console.log('[saimo-player] evento de erro');
        chamadas.current.aoErro?.('erro do player');
      });
    });
    return () => {
      const atual = hls.current;
      hls.current = null;
      video.current = null;
      (async () => {
        try {
          await atual?.unload();
          if (superficie.current) v.clearSurfaceHandle(superficie.current);
          await v.deinitialize();
        } catch {
          // fechando
        }
      })();
    };
  }, []);

  useEffect(() => {
    let cancelado = false;
    (async () => {
      await pronto.current;
      const v = video.current;
      if (!v || cancelado) return;
      try {
        if (hls.current) {
          await hls.current.unload();
          hls.current = null;
        } else {
          v.pause();
        }
        if (!url || cancelado) return;
        if (ehHls(url)) {
          console.log('[saimo-player] hls', url);
          const p = new HlsJsPlayer(v);
          hls.current = p;
          Promise.resolve(p.load({uri: url, secure: 'false', drm_scheme: '', drm_license_uri: ''}, true)).catch((e) => {
            console.log('[saimo-player] hls load falhou', String(e));
            chamadas.current.aoErro?.('não abriu');
          });
        } else {
          console.log('[saimo-player] url', url);
          v.src = url;
          v.play();
        }
      } catch (e) {
        console.log('[saimo-player] erro', String(e));
        chamadas.current.aoErro?.('não abriu');
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [url, recarga]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <KeplerVideoSurfaceView
        style={StyleSheet.absoluteFill}
        onSurfaceViewCreated={(h: string) => {
          superficie.current = h;
          pronto.current?.then(() => {
            video.current?.setSurfaceHandle(h);
            video.current?.play();
          });
        }}
        onSurfaceViewDestroyed={(h: string) => {
          video.current?.clearSurfaceHandle(h);
          superficie.current = null;
        }}
      />
    </View>
  );
};

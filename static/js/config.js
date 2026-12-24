/**
 * 🧬 GAJE Helix — Configuración Global y Control Centralizado de Versiones
 * Punto Único de Verdad (Single Source of Truth) para la Web UI, Web Workers y Service Worker.
 */

(function (scope) {
  'use strict';

  var VERSION = '1.7.4';
  var BUILD_DATE = '2026-12-18';
  var BUILD_HASH = 'chat-only-sync';

  var CONFIG = {
    version: VERSION,
    buildDate: BUILD_DATE,
    appName: 'GAJE Helix',
    appDescription: 'Motor de inferencia LLM y compresión semántica genómica.',
    
    // CDN oficial de modelos binarios .gaje
    cdnBaseUrl: 'https://huggingface.co/eaguilar/gaje-models/resolve/main/',
    
    // Modelo por defecto al iniciar (perfil Q4_0 + Q8_0 tied certificado)
    defaultModel: 'smollm2_135m.gaje',
    
    // Catálogo Maestro de Modelos (.gaje v2)
    modelsCatalog: [
      {
        id: 'smollm2_135m.gaje',
        name: 'smollm2_135m.gaje',
        title: 'SmolLM2 Pico 135M (Certificado)',
        badge: 'Q4_0 + Q8_0 · 93MB',
        size_bytes: 97789952,
        sizeMb: 93.3,
        ramMb: 150,
        blocks: 30,
        dim: 576,
        heads: '9 Heads / 3 KV (GQA 3x)',
        tokenizer: 'GTOK Nativo (SmolLM2 49k)',
        mobileOptimized: true,
        arch: 'SmolLM2-135M-Instruct (Q4_0 + Q8_0 tied)'
      },
      {
        id: 'qwen2_5_0_5b.gaje',
        name: 'qwen2_5_0_5b.gaje',
        title: 'Qwen 2.5 0.5B Instruct',
        badge: 'Q4_0 ChatML',
        size_bytes: 522190848,
        sizeMb: 498.0,
        ramMb: 600,
        blocks: 24,
        dim: 896,
        heads: '14 Heads / 2 KV (GQA 7x)',
        tokenizer: 'GTOK Qwen2.5 BPE 152k',
        mobileOptimized: true,
        arch: 'Qwen2.5-0.5B-Instruct (Q4_0 + GTOK ChatML)'
      },
      {
        id: 'gaje_nano_1.5b.gaje',
        name: 'gaje_nano_1.5b.gaje',
        title: 'Qwen 2.5 1.5B Instruct',
        badge: 'Q4_0 1.23GB',
        size_bytes: 1320702443,
        sizeMb: 1259.5,
        ramMb: 1600,
        blocks: 28,
        dim: 1536,
        heads: '12 Heads / 2 KV (GQA 6x)',
        tokenizer: 'GTOK Qwen2.5 BPE 152k',
        mobileOptimized: false,
        arch: 'Qwen2.5-1.5B-Instruct (Q4_0 + Q8_0)'
      },
      {
        id: 'gaje_prime_3b.gaje',
        name: 'gaje_prime_3b.gaje',
        title: 'Qwen 2.5 Prime 3B',
        badge: 'Q4_0 2.24GB',
        size_bytes: 2405181685,
        sizeMb: 2293.8,
        ramMb: 2600,
        blocks: 36,
        dim: 2048,
        heads: '16 Heads / 2 KV (GQA 8x)',
        tokenizer: 'Qwen2.5 BPE 152k',
        mobileOptimized: false,
        arch: 'Qwen2.5-3B (Q4_0)'
      },
      {
        id: 'max.gaje',
        name: 'max.gaje',
        title: 'GAJE Max (Experimental Q2_0 Born)',
        badge: 'Experimental 99MB',
        size_bytes: 104409712,
        sizeMb: 99.6,
        ramMb: 120,
        blocks: 8,
        dim: 256,
        heads: '8 Heads / 2 KV (GQA 4x)',
        tokenizer: 'GTOK v1.0 Nativo Incrustado',
        mobileOptimized: true,
        arch: 'Llama-256-8L (Q2_0 Experimental)'
      },
      {
        id: 'max_512_pro.gaje',
        name: 'max_512_pro.gaje',
        title: 'GAJE Max Pro 512 (Experimental Q2_0)',
        badge: 'Experimental 208MB',
        size_bytes: 217894512,
        sizeMb: 207.8,
        ramMb: 240,
        blocks: 12,
        dim: 512,
        heads: '8 Heads / 2 KV (GQA 4x)',
        tokenizer: 'GTOK Nativo',
        mobileOptimized: true,
        arch: 'Llama-512-12L (Q2_0 Experimental)'
      }
    ],

    /**
     * Retorna una URL con el parámetro de versión inyectado para control de caché
     */
    assetUrl: function (path) {
      if (!path) return '';
      var sep = path.indexOf('?') === -1 ? '?' : '&';
      return path + sep + 'v=' + encodeURIComponent(VERSION);
    },

    /**
     * Busca los metadatos de un modelo por su nombre/id
     */
    getModelMeta: function (modelId) {
      if (!modelId) return null;
      for (var i = 0; i < this.modelsCatalog.length; i++) {
        if (this.modelsCatalog[i].id === modelId || this.modelsCatalog[i].name === modelId) {
          return this.modelsCatalog[i];
        }
      }
      return null;
    },

    /**
     * Evalúa el perfil de hardware del cliente (RAM, concurrencia, soporte SIMD128)
     */
    getHardwareProfile: function () {
      var memGb = (typeof navigator !== 'undefined' && navigator.deviceMemory) ? navigator.deviceMemory : null;
      var cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) ? navigator.hardwareConcurrency : 2;
      var hasSimd = false;
      try {
        hasSimd = typeof WebAssembly !== 'undefined' && WebAssembly.validate(
          new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 8, 1, 6, 0, 65, 0, 253, 15, 11])
        );
      } catch (e) {
        hasSimd = false;
      }
      return {
        deviceMemoryGb: memGb,
        hardwareConcurrency: cores,
        hasSimd: hasSimd,
        isLowMemory: memGb !== null && memGb < 4
      };
    }
  };

  scope.GAJE_CONFIG = CONFIG;
})(typeof self !== 'undefined' ? self : this);

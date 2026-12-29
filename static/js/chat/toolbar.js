/* =============================================================================
   🧬 GAJE — static/js/chat/toolbar.js
   Controlador de la barra de herramientas: modelos, hardware, RAM y parciales.
   ============================================================================= */

window.ChatToolbarController = {
    _elementsBound: false,

    async init() {
        // Los controles del chat viven unificados dentro de #gaje-header (header.html)
        if (window.GajeUI && window.GajeUI.headerReady) {
            await window.GajeUI.headerReady;
        } else if (!document.getElementById('chat-overflow-menu-btn')) {
            await new Promise((resolve) => setTimeout(resolve, 60));
        }
        this.bindElements();
        const autoLoadEnabled = await this.loadEnvInfo();
        await this.loadModels(autoLoadEnabled);
    },

    clearChatInterface() {
        window.ChatStorage?.clearHistory();
        const chatWindow = document.getElementById('chat-window');
        if (chatWindow) {
            const messages = chatWindow.querySelectorAll('.message');
            messages.forEach(m => m.remove());
        }
        const starters = document.getElementById('chat-starters');
        if (starters) {
            starters.style.display = 'flex';
        }
    },

    bindElements() {
        if (this._elementsBound) return;
        const appContainer = document.querySelector('.app-container');
        if (!document.getElementById('chat-overflow-menu-btn') && !document.getElementById('model-select')) {
            return;
        }
        this._elementsBound = true;

        // Botones de control de ventana estilo macOS (Traffic lights)
        const btnClose = document.getElementById('win-btn-close');
        if (btnClose) {
            btnClose.addEventListener('click', () => {
                this.clearChatInterface();
            });
        }

        const btnMin = document.getElementById('win-btn-min');
        if (btnMin && appContainer) {
            btnMin.addEventListener('click', () => {
                appContainer.classList.remove('maximized');
                const isMin = appContainer.classList.toggle('minimized');
                btnMin.setAttribute('title', isMin ? 'Restaurar Ventana' : 'Minimizar Ventana');
            });
        }

        const btnMax = document.getElementById('win-btn-max');
        if (btnMax && appContainer) {
            btnMax.addEventListener('click', () => {
                appContainer.classList.remove('minimized');
                const isMax = appContainer.classList.toggle('maximized');
                btnMax.setAttribute('title', isMax ? 'Restaurar Tamaño' : 'Pantalla Completa');
            });
        }

        const modelSelect = document.getElementById('model-select');
        if (modelSelect) {
            modelSelect.addEventListener('change', () => {
                this.preloadModel(modelSelect.value);
            });
        }

        const modelToggleBtn = document.getElementById('model-toggle-btn');
        if (modelToggleBtn) {
            modelToggleBtn.addEventListener('click', () => this.toggleCurrentModel());
        }

        const stopAllBtn = document.getElementById('stop-all-models-btn');
        if (stopAllBtn) {
            stopAllBtn.addEventListener('click', () => this.stopAllModels());
        }

        const clearHistoryBtn = document.getElementById('clear-history-btn');
        if (clearHistoryBtn) {
            clearHistoryBtn.addEventListener('click', () => {
                this.clearChatInterface();
            });
        }

        const unloadModelBtn = document.getElementById('unload-model-btn');
        if (unloadModelBtn) {
            unloadModelBtn.addEventListener('click', () => this.unloadModels());
        }

        const exportLogBtn = document.getElementById('export-log-btn');
        if (exportLogBtn) {
            exportLogBtn.addEventListener('click', () => window.ChatUtils.generateProjectLog(exportLogBtn));
        }



        const engineModeSelect = document.getElementById('engine-mode-select');
        if (engineModeSelect) {
            engineModeSelect.addEventListener('change', (e) => this.onEngineModeChange(e.target.value));
        }

        const tempSlider = document.getElementById('temperature-slider');
        const tempVal = document.getElementById('temperature-val');
        if (tempSlider) {
            const currentTemp = window.ChatState.temperature ?? 0.3;
            tempSlider.value = currentTemp;
            if (tempVal) tempVal.innerText = currentTemp.toFixed(2);
            tempSlider.addEventListener('input', (e) => {
                const val = parseFloat(e.target.value);
                window.ChatState.temperature = val;
                if (tempVal) tempVal.innerText = val.toFixed(2);
                localStorage.setItem('gaje_temperature', val);
            });
        }

        const btnLoadLocalFlat = document.getElementById('load-local-flat-btn');
        const inputLocalFlat = document.getElementById('local-flat-file-input');
        if (btnLoadLocalFlat && inputLocalFlat) {
            btnLoadLocalFlat.addEventListener('click', () => inputLocalFlat.click());
            inputLocalFlat.addEventListener('change', (e) => this.onLocalFlatSelected(e));
        }

        // Menú Overflow (•••) y Píldora Viva de Modelo (#header-model-pill)
        const menuBtn = document.getElementById('chat-overflow-menu-btn');
        const menuDropdown = document.getElementById('chat-actions-dropdown');
        const modelPill = document.getElementById('header-model-pill');

        const toggleActionsDropdown = (focusModelSelect = false) => {
            if (!menuBtn || !menuDropdown) return;
            const navDropdown = document.getElementById('y2k-menu-dropdown');
            const navBtn = document.getElementById('y2k-menu-btn');
            if (navDropdown) navDropdown.classList.remove('open');
            if (navBtn) navBtn.setAttribute('aria-expanded', 'false');

            const isHidden = menuDropdown.hasAttribute('hidden');
            if (isHidden) {
                menuDropdown.removeAttribute('hidden');
                menuBtn.setAttribute('aria-expanded', 'true');
                if (focusModelSelect) {
                    const sel = document.getElementById('model-select');
                    if (sel) setTimeout(() => sel.focus(), 40);
                }
            } else {
                menuDropdown.setAttribute('hidden', '');
                menuBtn.setAttribute('aria-expanded', 'false');
            }
        };

        if (menuBtn && menuDropdown) {
            menuBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleActionsDropdown(false);
            });

            if (modelPill) {
                modelPill.addEventListener('click', (e) => {
                    e.stopPropagation();
                    toggleActionsDropdown(true);
                });
            }

            document.addEventListener('click', (e) => {
                if (!menuDropdown.contains(e.target) && e.target !== menuBtn && !menuBtn.contains(e.target) && (!modelPill || (e.target !== modelPill && !modelPill.contains(e.target)))) {
                    menuDropdown.setAttribute('hidden', '');
                    menuBtn.setAttribute('aria-expanded', 'false');
                }
            });

            menuDropdown.querySelectorAll('.chat-menu-item:not(.engine-select-item):not(.model-select-menu-item)').forEach(item => {
                item.addEventListener('click', () => {
                    menuDropdown.setAttribute('hidden', '');
                    menuBtn.setAttribute('aria-expanded', 'false');
                });
            });
        }

        this.updateHeaderModelPill();
        this.initGlobalFileDrop();
    },

    initGlobalFileDrop() {
        if (this._dropBound) return;
        this._dropBound = true;

        const overlay = document.getElementById('gaje-drop-overlay');
        if (!overlay) return;

        let dragDepth = 0;
        const hasFiles = (e) => {
            const types = e.dataTransfer?.types;
            if (!types) return false;
            return Array.from(types).includes('Files');
        };

        const showOverlay = () => {
            overlay.hidden = false;
            overlay.setAttribute('aria-hidden', 'false');
            overlay.classList.add('active');
        };

        const hideOverlay = () => {
            dragDepth = 0;
            overlay.classList.remove('active');
            overlay.hidden = true;
            overlay.setAttribute('aria-hidden', 'true');
        };

        window.addEventListener('dragenter', (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            dragDepth += 1;
            showOverlay();
        });

        window.addEventListener('dragover', (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        });

        window.addEventListener('dragleave', (e) => {
            if (!hasFiles(e)) return;
            dragDepth = Math.max(0, dragDepth - 1);
            if (dragDepth === 0) hideOverlay();
        });

        window.addEventListener('drop', (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            hideOverlay();
            const file = e.dataTransfer?.files?.[0];
            if (!file) return;
            const lower = (file.name || '').toLowerCase();
            if (!lower.endsWith('.gaje') && !lower.endsWith('.flat')) {
                window.ChatUtils?.showToast(`Formato no compatible (${file.name}). Arrastra un modelo .gaje o .flat.`, 'warning', 4500);
                return;
            }
            this.loadLocalGajeFile(file);
        });
    },

    isStaticEnvironment() {
        return window.location.hostname.includes('vercel.app') ||
               window.location.hostname.includes('github.io') ||
               (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1');
    },

    async loadModels(autoLoadEnabled = true) {
        const modelSelect = document.getElementById('model-select');
        if (!modelSelect) return;

        // Entorno estático (Zero-Server / Vercel / PWA): Catálogo verificado sin peticiones 404
        if (this.isStaticEnvironment()) {
            const catalog = (window.GAJE_CONFIG && window.GAJE_CONFIG.modelsCatalog) ? window.GAJE_CONFIG.modelsCatalog : [
                { id: 'max_512_pro.gaje', name: 'max_512_pro.gaje', title: 'GAJE Max Pro 512', badge: 'Pro 208MB GTOK', mobileOptimized: true },
                { id: 'max.gaje', name: 'max.gaje', title: 'GAJE Max (Llama-Born)', badge: 'Insignia 99MB GTOK', mobileOptimized: true }
            ];
            window.ChatState.modelsData = catalog;
            modelSelect.innerHTML = '';
            catalog.forEach(m => {
                const opt = document.createElement('option');
                opt.value = m.id || m.name;
                const isServerOnly = (m.mobileOptimized === false);
                opt.innerText = isServerOnly
                    ? `${m.title} · [${m.badge} - Requiere Servidor]`
                    : `${m.title} · [${m.badge}]`;
                if ((m.id || m.name) === (window.GAJE_CONFIG?.defaultModel || 'max_512_pro.gaje')) {
                    opt.selected = true;
                }
                modelSelect.appendChild(opt);
            });
            this.updateModelMeta();
            return;
        }

        try {
            const response = await fetch('/api/models');
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (data && data.models && data.models.length > 0) {
                // Filtrar modelos válidos .gaje y .flat (unificación nativa)
                const gajeModels = data.models.filter(m => {
                    const n = m.name || m.id || '';
                    return n.endsWith('.gaje') || n.endsWith('.flat');
                });
                window.ChatState.modelsData = gajeModels.length > 0 ? gajeModels : data.models;
                modelSelect.innerHTML = '';
                window.ChatState.modelsData.forEach(model => {
                    const opt = document.createElement('option');
                    opt.value = model.name;
                    let label = model.name;
                    if (label === 'max.gaje') label = 'GAJE Max · [Insignia 99MB GTOK]';
                    else if (label === 'max_512.gaje') label = 'GAJE Max 512 · [Contexto Extendido 208MB]';
                    else if (label === 'max_512_pro.gaje') label = 'GAJE Max 512 Pro · [Genómico Pro 208MB]';
                    else if (label.endsWith('.gaje') || label.endsWith('.flat')) {
                        label = label.replace(/\.(gaje|flat)$/, '') + ' · [GAJE Model]';
                    }
                    opt.innerText = label;
                    if (model.name === (window.GAJE_CONFIG?.defaultModel || 'max.gaje')) {
                        opt.selected = true;
                    }
                    modelSelect.appendChild(opt);
                });
                this.updateModelMeta();
            }
        } catch (err) {
            const catalog = (window.GAJE_CONFIG && window.GAJE_CONFIG.modelsCatalog) ? window.GAJE_CONFIG.modelsCatalog : [
                { id: 'max.gaje', name: 'max.gaje', title: 'GAJE Max (Llama-Born)', badge: 'Insignia 99MB GTOK', size_bytes: 104409712 }
            ];
            window.ChatState.modelsData = catalog;
            this.updateModelMeta();
        }
    },

    async loadEnvInfo() {
        if (this.isStaticEnvironment()) {
            this.onEngineModeChange('wasm');
            this.populateClientTelemetry();
            return false;
        }

        try {
            const response = await fetch('/api/info');
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const info = await response.json();
            if (!info || info.error) return true;
            window.ChatState.envData = info;
            this.renderEnvInfo(info);
            return info.auto_load_model !== false;
        } catch (err) {
            this.onEngineModeChange('wasm');
            this.populateClientTelemetry();
            return false;
        }
    },

    populateClientTelemetry() {
        const getGpuRenderer = () => {
            try {
                const canvas = document.createElement('canvas');
                const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
                if (!gl) return 'Aceleración WebGL Integrada';
                const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
                return debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : 'Aceleración GPU WebGL Activa';
            } catch (e) {
                return 'Aceleración por Hardware (Browser)';
            }
        };

        const cores = navigator.hardwareConcurrency || 8;
        const memoryGb = navigator.deviceMemory ? `~${navigator.deviceMemory} GB` : 'RAM Dinámica';
        const clientPlatform = navigator.userAgent.includes('Android') ? 'Android ARM' :
                               navigator.userAgent.includes('iPhone') ? 'iOS Apple Silicon' :
                               navigator.userAgent.includes('Linux') ? 'Linux x86_64' :
                               navigator.userAgent.includes('Mac') ? 'macOS Darwin' : 'Windows x86_64';

        const clientEnv = {
            software: `GAJE Genomic Runtime (Tronco Encefálico SIMD128) · v${window.GAJE_CONFIG?.version || '1.7.4'}`,
            hardware: `${clientPlatform} (${cores} Cores, ${memoryGb} RAM)`,
            architecture: `${clientPlatform} (Cores: ${cores})`,
            cores: cores,
            gpu: getGpuRenderer(),
            simd: 'SIMD128 Genómico + Memoria Zero-Copy (Cliente)',
            throughput: 'Inferencia en Tronco Encefálico Local (Zero-Server)',
            island: {
                memory_type: '.gmem (IndexedDB GajeHelixDB Zero-Server)',
                retrieval_latency_ms: 0.45,
                context_budget: 512,
                pills: ['⚡ Episódica', '📚 Documental', '💬 Conversación']
            }
        };

        window.ChatState.envData = clientEnv;
        this.renderEnvInfo(clientEnv);
    },

    renderEnvInfo(info) {
        const setTxt = (id, txt) => {
            const el = document.getElementById(id);
            if (el) el.innerText = txt || '---';
        };

        setTxt('sf-val', info.software);
        setTxt('hd-val', info.hardware);
        setTxt('arch-val', info.architecture);
        setTxt('simd-val', info.simd);
        setTxt('cores-val', info.cores || '---');

        setTxt('modal-sf-val', info.software);
        setTxt('modal-hd-val', info.hardware);
        setTxt('modal-arch-val', info.architecture);
        setTxt('modal-simd-val', info.simd);
        setTxt('modal-cores-val', info.cores || '---');

        const status = document.querySelector('.status-text');
        if (status && info.simd) status.innerText = info.simd + ' Optimized';

        const gpuHeaderBadge = document.getElementById('gpu-header-badge');
        const gpuHeaderText = document.getElementById('gpu-header-text');
        const modalGpuVal = document.getElementById('modal-gpu-val');
        if (info.gpu) {
            const gpuName = (typeof info.gpu === 'object') ? `${info.gpu.device_name} (${info.gpu.backend})` : info.gpu;
            if (gpuHeaderBadge) gpuHeaderBadge.style.display = 'inline-flex';
            if (gpuHeaderText) gpuHeaderText.innerText = `🎮 GPU Activa`;
            if (modalGpuVal) modalGpuVal.innerText = gpuName;
        } else {
            if (gpuHeaderBadge) gpuHeaderBadge.style.display = 'none';
            if (modalGpuVal) modalGpuVal.innerText = 'No activa (Fallback CPU SIMD)';
        }

        if (info.island) {
            const pillsHtml = (info.island.pills || []).map(p => {
                let typeClass = 'pill-generic';
                const lower = p.toLowerCase();
                if (lower.includes('episod')) typeClass = 'pill-episodic';
                else if (lower.includes('doc')) typeClass = 'pill-documental';
                else if (lower.includes('convers')) typeClass = 'pill-conversational';
                return `<span class="island-pill ${typeClass}">${p}</span>`;
            }).join('');

            const p1 = document.getElementById('island-pills');
            if (p1) p1.innerHTML = pillsHtml;
            const p2 = document.getElementById('modal-island-pills');
            if (p2) p2.innerHTML = pillsHtml;

            if (info.island.memory_type) {
                setTxt('island-mem-val', info.island.memory_type);
                setTxt('modal-island-mem-val', info.island.memory_type);
            }
            if (info.island.retrieval_latency_ms != null) {
                setTxt('island-lat-val', `${info.island.retrieval_latency_ms} ms`);
                setTxt('modal-island-lat-val', `${info.island.retrieval_latency_ms} ms`);
            }
            if (info.island.context_budget != null) {
                setTxt('island-budget-val', `${info.island.context_budget} tokens`);
                setTxt('modal-island-budget-val', `${info.island.context_budget} tokens`);
            }
        }
    },

    updateModelMeta() {
        const modelSelect = document.getElementById('model-select');
        const modelDate = document.getElementById('model-date');
        const modelSize = document.getElementById('model-size');
        const modelRam = document.getElementById('model-ram');

        if (!modelSelect) return;
        const selected = modelSelect.value;
        window.ChatState.activeModel = selected;

        const composerModelEl = document.getElementById('composer-active-model-name');
        if (composerModelEl && selected) {
            const cleanName = selected.replace('.gaje.flat', '').replace('.flat', '').replace('.gaje', '');
            composerModelEl.innerText = cleanName;
        }

        this.updateHeaderModelPill();

        const model = window.ChatState.modelsData.find(m => m.name === selected);
        if (!model) return;

        if (model.date && modelDate) modelDate.innerText = model.date;
        if (model.size_bytes != null && modelSize) modelSize.innerText = window.ChatUtils.formatBytes(model.size_bytes);
        if (modelRam) {
            const ramMb = model.ram_mb || 0;
            const ramText = ramMb > 0 ? (ramMb >= 1024 ? (ramMb / 1024).toFixed(2) + ' GB' : ramMb.toFixed(0) + ' MB') : (this.engineMode === 'wasm' ? 'WASM Local' : 'RAM —');
            modelRam.innerHTML = `<span class="ram-led ${ramMb > 0 || this.engineMode === 'wasm' ? 'active' : ''}"></span><span>${ramText}</span>`;
            modelRam.setAttribute('title', `RAM: ${ramText} · HD: ${window.ChatUtils.formatBytes(model.size_bytes)} · Creado: ${model.date || '—'}`);
        }
    },

    async refreshModelMeta(modelName) {
        try {
            const response = await fetch('/api/models');
            const data = await response.json();
            if (data && data.models && data.models.length > 0) {
                window.ChatState.modelsData = data.models;
                this.updateModelMeta();
            }
        } catch (err) {
            console.log('No se pudo refrescar los metadatos del modelo.');
        }
    },

    updateHeaderModelPill(explicitStatus = null) {
        const pill = document.getElementById('header-model-pill');
        const nameEl = document.getElementById('header-model-pill-name');
        const modeEl = document.getElementById('header-model-pill-mode');
        if (!pill) return;

        const modelSelect = document.getElementById('model-select');
        const rawModel = (modelSelect && modelSelect.value) || window.ChatState?.activeModel || 'smollm2_135m.gaje';
        const cleanName = rawModel.replace('.gaje.flat', '').replace('.flat', '').replace('.gaje', '');
        const mode = window.ChatState?.engineMode || 'native';
        const modeLabel = mode === 'wasm' ? 'WASM' : 'Nativo';

        if (nameEl) nameEl.textContent = cleanName;
        if (modeEl) modeEl.textContent = modeLabel;

        let status = explicitStatus;
        if (!status) {
            if (this._isLoadingModel) {
                status = 'loading';
            } else if (mode === 'wasm') {
                status = window.ChatState?.isWasmModelLoaded ? 'ready' : 'idle';
            } else {
                const activeToggle = document.getElementById('model-toggle-btn');
                status = (activeToggle && activeToggle.classList.contains('active')) ? 'ready' : 'idle';
            }
        }
        pill.setAttribute('data-status', status);
        pill.setAttribute('data-tooltip', `${cleanName} · ${modeLabel} (${status}) — clic para cambiar`);
    },

    setModelLoading(active) {
        this._isLoadingModel = Boolean(active);
        const modelLoadBar = document.getElementById('model-load-bar');
        const chatWindow = document.getElementById('chat-window');
        if (modelLoadBar) {
            modelLoadBar.hidden = !active;
            modelLoadBar.setAttribute('aria-valuetext', active ? 'cargando' : 'inactivo');
        }
        if (chatWindow) chatWindow.setAttribute('aria-busy', active ? 'true' : 'false');
        this.updateHeaderModelPill(active ? 'loading' : null);
    },

    async preloadModel(modelName) {
        if (!modelName) return;
        const modelSelect = document.getElementById('model-select');
        const userInput = document.getElementById('user-input');
        const sendBtn = document.getElementById('send-btn');

        this.updateModelMeta();

        // En modo WASM o entorno estático (ej. Vercel), activar de inmediato y precargar desde caché si está disponible
        if (this.engineMode === 'wasm' || this.isStaticEnvironment()) {
            if (this.engineMode !== 'wasm') this.onEngineModeChange('wasm');
            this.setModelLoading(false);
            if (modelSelect) modelSelect.disabled = false;
            if (userInput) userInput.disabled = false;
            if (sendBtn) sendBtn.disabled = false;
            this.updateModelToggleState(true);

            // Verificación preventiva de compatibilidad con modo WASM
            const meta = window.GAJE_CONFIG?.getModelMeta(modelName);
            if (meta && meta.mobileOptimized === false) {
                window.ChatUtils?.showToast(`ℹ️ [${meta.title || modelName}] requiere Modo Servidor Nativo (1.5GB+). Para ejecución en navegador (WASM), utiliza GAJE Max Pro 512 o GAJE Max.`, 'warning', 6000);
            }

            // Verificación preventiva de perfil de hardware
            if (window.GAJE_CONFIG && typeof window.GAJE_CONFIG.getHardwareProfile === 'function') {
                const hw = window.GAJE_CONFIG.getHardwareProfile();
                if (!hw.hasSimd) {
                    window.ChatUtils?.showToast('⚠️ Tu navegador no reporta soporte WebAssembly SIMD128. La inferencia local puede ser más lenta.', 'warning', 4500);
                } else if (hw.isLowMemory) {
                    window.ChatUtils?.showToast(`ℹ️ Memoria del dispositivo: ~${hw.deviceMemoryGb}GB. Se recomienda usar modelos optimizados en modo local.`, 'info', 4000);
                }
            }

            if (window.GajeDB && !window.ChatState.isWasmModelLoaded) {
                window.GajeDB.getCachedModel(modelName).then(cachedBuf => {
                    if (cachedBuf && cachedBuf.byteLength >= 4096) {
                        let gtokLen = 0n;
                        try {
                            const dv = new DataView(cachedBuf);
                            gtokLen = dv.getBigUint64(88, true);
                        } catch (e) { gtokLen = 0n; }

                        if (gtokLen > 0n) {
                            const worker = window.ChatEngineController?.initWasmWorker();
                            if (worker) {
                                worker.postMessage({ action: 'load_model', payload: { buffer: cachedBuf, modelName } }, [cachedBuf]);
                            }
                        }
                    }
                }).catch(() => {});
            }
            return;
        }

        if (modelSelect) modelSelect.disabled = true;
        if (userInput) userInput.disabled = true;
        if (sendBtn) sendBtn.disabled = true;

        this.setModelLoading(true);
        window.ChatUtils?.showToast(`Cargando organismo genómico [${modelName}]...`, 'info', 3000);

        try {
            const response = await fetch('/api/load_model', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ model: modelName })
            });

            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (data.status === 'ok') {
                window.ChatUtils?.showToast(`Organismo [${modelName}] listo en memoria`, 'success', 3000);
                this.updateModelToggleState(true);
                await this.refreshModelMeta(modelName);
            } else {
                window.ChatUtils?.showToast(`Error cargando el modelo: ${data.error}`, 'error', 5000);
                this.updateModelToggleState(false);
            }
        } catch (err) {
            console.warn('[GAJE] Servidor backend no disponible. Cambiando a modo WebAssembly In-Browser.');
            this.onEngineModeChange('wasm');
            this.updateModelToggleState(true);
        } finally {
            this.setModelLoading(false);
            if (modelSelect) modelSelect.disabled = false;
            if (userInput) {
                userInput.disabled = false;
                userInput.focus();
            }
            if (sendBtn) sendBtn.disabled = false;
            this.loadEnvInfo();
        }
    },

    updateModelToggleState(isActive) {
        const toggleBtn = document.getElementById('model-toggle-btn');
        const toggleText = document.getElementById('model-toggle-text');
        if (!toggleBtn) return;

        if (isActive) {
            toggleBtn.classList.remove('inactive');
            toggleBtn.classList.add('active');
            if (toggleText) toggleText.textContent = 'Activo';
            toggleBtn.setAttribute('data-tooltip', 'Modelo activo en RAM (Haz clic para desactivar)');
        } else {
            toggleBtn.classList.remove('active');
            toggleBtn.classList.add('inactive');
            if (toggleText) toggleText.textContent = 'Inactivo';
            toggleBtn.setAttribute('data-tooltip', 'Modelo inactivo (Haz clic para activar en RAM)');
        }
        this.updateHeaderModelPill(isActive ? 'ready' : 'idle');
    },

    async toggleCurrentModel() {
        const toggleBtn = document.getElementById('model-toggle-btn');
        const isActive = toggleBtn ? toggleBtn.classList.contains('active') : true;
        const modelSelect = document.getElementById('model-select');
        const modelName = modelSelect ? modelSelect.value : (window.ChatState?.activeModel || 'max.gaje');

        if (isActive) {
            await this.unloadModels();
            this.updateModelToggleState(false);
        } else {
            await this.preloadModel(modelName);
            this.updateModelToggleState(true);
        }
    },

    async stopAllModels() {
        // 1. Detener streaming activo de inferencia si existe
        const stopBtn = document.getElementById('stop-btn');
        if (stopBtn && !stopBtn.hidden) {
            stopBtn.click();
        }

        window.ChatUtils?.showToast('Deteniendo inferencia y purgando modelos de la sesión', 'warning', 3000);
        await this.unloadModels();
        this.updateModelToggleState(false);
    },

    async unloadModels() {
        const unloadModelBtn = document.getElementById('unload-model-btn');
        if (unloadModelBtn) unloadModelBtn.disabled = true;
        window.ChatUtils?.showToast('Purgando modelos de la memoria RAM...', 'info', 2000);
        try {
            const response = await fetch('/api/unload_model', { method: 'POST' });
            const data = await response.json();
            if (data.status === 'ok') {
                window.ChatUtils?.showToast('Memoria RAM liberada al 100%. Modelos inactivos.', 'success', 3000);
                window.ChatState.modelsData.forEach(m => { m.ram_mb = 0.0; });
                this.updateModelToggleState(false);
                this.updateModelMeta();
                this.loadEnvInfo();
            } else {
                window.ChatUtils?.showToast(`Error liberando modelos: ${data.error}`, 'error', 4000);
            }
        } catch (err) {
            window.ChatUtils?.showToast('Error de conexión al intentar liberar la memoria.', 'error', 4000);
            console.error(err);
        } finally {
            if (unloadModelBtn) unloadModelBtn.disabled = false;
        }
    },

    onEngineModeChange(mode) {
        window.ChatState.engineMode = mode;
        const wasmHeaderBadge = document.getElementById('wasm-header-badge');
        const gpuHeaderBadge = document.getElementById('gpu-header-badge');
        const modelSelect = document.getElementById('model-select');

        if (mode === 'wasm') {
            if (wasmHeaderBadge) wasmHeaderBadge.style.display = 'inline-flex';
            if (gpuHeaderBadge) gpuHeaderBadge.style.display = 'none';

            if (modelSelect && !modelSelect.value.endsWith('.gaje')) {
                modelSelect.value = 'max.gaje';
                this.updateModelMeta();
                window.ChatUtils?.showToast('Seleccionado GAJE Max (Llama-Born) para WebAssembly', 'info', 3000);
            }

            window.ChatEngineController?.initWasmWorker();
            window.ChatUtils?.showToast('Modo In-Browser WASM (Zero-Server) activado', 'info', 3000);
        } else {
            if (wasmHeaderBadge) wasmHeaderBadge.style.display = 'none';
            window.ChatEngineController?.stopAutonomicTick();
            if (window.ChatState.envData && window.ChatState.envData.gpu && gpuHeaderBadge) {
                gpuHeaderBadge.style.display = 'inline-flex';
            }
            window.ChatUtils?.showToast('Modo Servidor Nativo (AVX2/GPU) activado', 'info', 3000);
        }
        this.updateHeaderModelPill();
        this.initGlobalFileDrop();
    },

    initGlobalFileDrop() {
        if (this._dropBound) return;
        this._dropBound = true;

        const overlay = document.getElementById('gaje-drop-overlay');
        if (!overlay) return;

        let dragDepth = 0;
        const hasFiles = (e) => {
            const types = e.dataTransfer?.types;
            if (!types) return false;
            return Array.from(types).includes('Files');
        };

        const showOverlay = () => {
            overlay.hidden = false;
            overlay.setAttribute('aria-hidden', 'false');
            overlay.classList.add('active');
        };

        const hideOverlay = () => {
            dragDepth = 0;
            overlay.classList.remove('active');
            overlay.hidden = true;
            overlay.setAttribute('aria-hidden', 'true');
        };

        window.addEventListener('dragenter', (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            dragDepth += 1;
            showOverlay();
        });

        window.addEventListener('dragover', (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        });

        window.addEventListener('dragleave', (e) => {
            if (!hasFiles(e)) return;
            dragDepth = Math.max(0, dragDepth - 1);
            if (dragDepth === 0) hideOverlay();
        });

        window.addEventListener('drop', (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            hideOverlay();
            const file = e.dataTransfer?.files?.[0];
            if (!file) return;
            const lower = (file.name || '').toLowerCase();
            if (!lower.endsWith('.gaje') && !lower.endsWith('.flat')) {
                window.ChatUtils?.showToast(`Formato no compatible (${file.name}). Arrastra un modelo .gaje o .flat.`, 'warning', 4500);
                return;
            }
            this.loadLocalGajeFile(file);
        });
    },

    async onLocalFlatSelected(e) {
        const file = e.target?.files?.[0];
        if (!file) return;
        try {
            await this.loadLocalGajeFile(file);
        } finally {
            if (e.target) e.target.value = '';
        }
    },

    async loadLocalGajeFile(file) {
        if (!file) return;

        const engineModeSelect = document.getElementById('engine-mode-select');
        if (engineModeSelect) {
            engineModeSelect.value = 'wasm';
            engineModeSelect.dispatchEvent(new Event('change'));
        }

        const worker = window.ChatEngineController?.initWasmWorker();
        this.setModelLoading(true);
        window.ChatComposerController?.addMessage(`📂 Cargando modelo local ${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB)...`, 'system');

        try {
            const modelName = file.name;

            // 0. Validar cabecera binaria FlatHeaderV2 en los primeros 4 KB antes de cargar
            let headerMeta = null;
            if (window.GajeDB && typeof window.GajeDB.validateFlatHeaderV2 === 'function') {
                headerMeta = await window.GajeDB.validateFlatHeaderV2(file);
                const gtokLabel = headerMeta.hasGtok ? 'GTOK incrustado' : 'sin GTOK';
                window.ChatComposerController?.addMessage(
                    `✅ FlatHeaderV2 válido: ${headerMeta.quantFormat} · ${headerMeta.archNBlocks}L · D=${headerMeta.archNEmbd} · ${headerMeta.numTensors} tensores (${gtokLabel}).`,
                    'system'
                );
            }

            // 1. Persistir archivo grande en OPFS en chunks (sin duplicar en memoria JS)
            let streamedToOpfs = false;
            if (window.GajeDB && typeof window.GajeDB.streamFileToOPFS === 'function') {
                streamedToOpfs = await window.GajeDB.streamFileToOPFS(modelName, file);
            }

            // 2. Leer buffer una sola vez y transferirlo zero-copy (Transferable) al Web Worker
            const buffer = await file.arrayBuffer();

            if (!streamedToOpfs && window.GajeDB && typeof window.GajeDB.saveCachedModel === 'function') {
                await window.GajeDB.saveCachedModel(modelName, buffer);
            }

            await new Promise((resolve, reject) => {
                const handler = async (ev) => {
                    if (ev.data.status === 'model_loaded') {
                        worker.removeEventListener('message', handler);
                        window.ChatState.isWasmModelLoaded = true;
                        window.ChatState.wasmActiveModelName = modelName;
                        window.ChatState.wasmActiveModelInfo = ev.data.info || null;
                        window.ChatState.activeModel = modelName;

                        if (window.GajeDB) {
                            const docBuf = await window.GajeDB.loadMemoryIsland(modelName, 'documental');
                            if (docBuf) worker.postMessage({ action: 'import_memory', payload: { niche: 'documental', buffer: docBuf } });
                            const convBuf = await window.GajeDB.loadMemoryIsland(modelName, 'conversational');
                            if (convBuf) worker.postMessage({ action: 'import_memory', payload: { niche: 'conversational', buffer: convBuf } });
                        }
                        resolve();
                    } else if (ev.data.status === 'error') {
                        worker.removeEventListener('message', handler);
                        reject(new Error(ev.data.error));
                    }
                };
                worker.addEventListener('message', handler);
                worker.postMessage({ action: 'load_model', payload: { buffer, modelName } }, [buffer]);
            });

            // 2. Actualizar estado y selector de modelos en la barra de herramientas
            window.ChatState.isWasmModelLoaded = true;
            window.ChatState.wasmActiveModelName = modelName;
            window.ChatState.activeModel = modelName;

            const modelSelect = document.getElementById('model-select');
            if (modelSelect) {
                let existingOpt = Array.from(modelSelect.options).find(opt => opt.value === modelName);
                if (!existingOpt) {
                    existingOpt = document.createElement('option');
                    existingOpt.value = modelName;
                    const cleanName = modelName.replace('.gaje', '').replace('.flat', '');
                    const badge = modelName.endsWith('.gaje') ? 'Local .gaje' : 'Local';
                    existingOpt.innerText = `${cleanName} · [${badge}]`;
                    modelSelect.appendChild(existingOpt);
                }
                modelSelect.value = modelName;
            }
            this.updateModelToggleState(true);
            this.updateModelMeta();
            window.ChatComposerController?.addMessage(`Organismo local [${modelName}] cargado y listo en el Tronco Encefálico Local.`, 'system');
        } catch (err) {
            console.error('Error cargando modelo flat local:', err);
            window.ChatUtils?.showToast(`Error cargando modelo local: ${err.message}`, 'error', 5000);
            window.ChatComposerController?.addMessage(`Error cargando modelo local: ${err.message}`, 'system');
        } finally {
            this.setModelLoading(false);
        }
    },

    clearChatInterface() {
        // Cerrar menú dropdown si está abierto
        const menuDropdown = document.getElementById('chat-actions-dropdown');
        const menuBtn = document.getElementById('chat-overflow-menu-btn');
        if (menuDropdown) menuDropdown.setAttribute('hidden', '');
        if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');

        // Alerta y notificación visual Y2K inmediata
        if (window.ChatUtils && typeof window.ChatUtils.showToast === 'function') {
            window.ChatUtils.showToast('Borrando historial de conversación y reiniciando sesión...', 'warning', 3500, {
                code: 'GAJE-PURGE'
            });
        }

        // Limpiar persistencia IndexedDB y local
        if (window.ChatStorage && typeof window.ChatStorage.clearHistory === 'function') {
            window.ChatStorage.clearHistory();
        } else {
            localStorage.removeItem('gaje_chat_history');
            localStorage.removeItem('gaje_chat_session');
        }

        // Purgar mensajes del DOM
        const chatWindow = document.getElementById('chat-window');
        if (chatWindow) {
            const messages = chatWindow.querySelectorAll('.message');
            messages.forEach(m => {
                if (!m.classList.contains('system')) {
                    m.remove();
                }
            });

            // Re-mostrar tarjetas iniciales de prompt (starter cards)
            const starters = document.getElementById('chat-starters');
            if (starters) starters.style.display = '';
        }

        // Mensaje de sistema informativo en consola
        window.ChatComposerController?.addMessage('🧬 Historial de conversación purgado. Sesión y memoria restauradas.', 'system');
    }
};
